import { callGemini, getGeminiModelName, isGeminiConfigured } from "../gemini";
import { fetchGithubRepos } from "../free-sources";
import { buildEvidenceIndex, hostOf, wordCount, type EvidenceEntry } from "../evidence";
import { isRateLimitError, parseModelJsonValue } from "../gazette";
import { completeWithGroqKey, getGroqApiKeys, getGroqModelName, rateLimitWaitMs, type RawEdition } from "../groq";
import { groundDraft } from "../grounding";
import { logEvent } from "../logger";
import type { SearchResult } from "../types";
import { fetchArticleText, type ArticleText } from "./article";
import { gatherCandidates, planEdition, splitIntoLanes, type PlanItem } from "./plan";

/**
 * The printing workflow:
 *
 *   1. KEYS     every Groq key (and Gemini) is tested before anything starts
 *   2. GATHER   each section's feeds
 *   3. PLAN     code dedupes, ranks and picks the stories; the model never chooses
 *   4. SPLIT    stories are dealt equally across the working Groq keys
 *   5. WRITE    one lane per key, side by side; inside a lane strictly one story
 *               at a time: fetch full article → draft → check ("ack") → next
 *   6. RESCUE   a story that fails twice, or a dead key's queue, goes to Gemini
 *   7. ASSEMBLE one raw edition for the existing fact check and save
 */

const PER_SECTION = Number(process.env.PRINT_PER_SECTION ?? 5);
const MIN_SECTION = Number(process.env.PRINT_MIN_SECTION ?? 3);
/** Characters of article text sent to the model; about four per token. */
const MAX_TEXT_CHARS = Number(process.env.PRINT_MAX_TEXT_CHARS ?? 3500);
/** Tokens a key may spend per minute. Groq's on_demand tier allows 8,000. */
const TPM_LIMIT = Number(process.env.PRINT_TPM ?? 7000);
/** No new story is started after this long since the run began; the edition is published with what is written. */
const WRITE_BUDGET_MS = Number(process.env.PRINT_BUDGET_MS ?? 230_000);
export const MIN_STORIES_TO_PUBLISH = 2;
const PROBE_TIMEOUT_MS = 8_000;
const MAX_RATE_LIMIT_WAIT_MS = 40_000;

const SYSTEM_PROMPT = `You are a news writer for The Silicon Gazette, a daily broadsheet for the tech industry.
Write ONLY from the SOURCE TEXT you are given. Never add background, analysis, predictions, quotes or numbers that the source text does not contain.
Every name, figure and claim must appear in the source text. Write in plain, factual newspaper style, in your own words.
Respond with valid JSON only, no markdown fences.`;

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/* -------------------------------------------------------------------------- */
/* 1. Keys                                                                     */
/* -------------------------------------------------------------------------- */

interface GroqLane {
  id: string;
  key: string;
}

export interface KeyReport {
  groq: GroqLane[];
  rejected: string[];
  gemini: boolean;
}

/** Listing models costs no tokens: a 401/403 means the key is dead, a 429 only that it is busy. */
async function probeGroq(key: string): Promise<"usable" | "rejected" | "unreachable"> {
  try {
    const response = await fetch("https://api.groq.com/openai/v1/models", {
      headers: { Authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(PROBE_TIMEOUT_MS)
    });
    if (response.ok || response.status === 429) return "usable";
    if (response.status === 401 || response.status === 403) return "rejected";
    return "unreachable";
  } catch {
    return "unreachable";
  }
}

async function probeGemini(): Promise<boolean> {
  if (!isGeminiConfigured()) return false;
  try {
    const response = await fetch("https://generativelanguage.googleapis.com/v1beta/models?pageSize=1", {
      headers: { "x-goog-api-key": process.env.GEMINI_API_KEY ?? "" },
      signal: AbortSignal.timeout(PROBE_TIMEOUT_MS)
    });
    return response.ok;
  } catch {
    return false;
  }
}

export async function discoverKeys(): Promise<KeyReport> {
  const keys = getGroqApiKeys();
  const [states, gemini] = await Promise.all([Promise.all(keys.map(probeGroq)), probeGemini()]);
  let usable = keys.filter((_, index) => states[index] === "usable");
  // If every probe failed to connect the probe itself is suspect: try the keys anyway.
  if (usable.length === 0) usable = keys.filter((_, index) => states[index] === "unreachable");
  const rejected = keys.map((_, index) => (states[index] === "rejected" ? `groq-${index + 1}` : null)).filter((id): id is string => id !== null);
  const groq = usable.map((key) => ({ id: `groq-${keys.indexOf(key) + 1}`, key }));
  logEvent("info", "printing.keys", { groqConfigured: keys.length, groqUsable: groq.length, rejected: rejected.join(",") || "none", gemini });
  return { groq, rejected, gemini };
}

/* -------------------------------------------------------------------------- */
/* 5. Writing one story                                                        */
/* -------------------------------------------------------------------------- */

interface Written {
  id: string;
  kind: "lead" | "story";
  item: PlanItem;
  headline: string;
  deck?: string;
  summary: string;
  textSource: ArticleText["source"];
  /** Text the story was written from: what the final fact check compares it with. */
  evidenceText: string;
  writtenBy: string;
  tokens: number;
  trimmed: number;
  attempts: number;
}

class KeyRejected extends Error {}

function buildPrompt(item: PlanItem, text: string, source: ArticleText["source"]): string {
  const lead = item.kind === "lead";
  const length =
    source === "article"
      ? lead
        ? "3 short paragraphs separated by \\n\\n, 160-260 words in total"
        : "2 short paragraphs separated by \\n\\n, 90-170 words in total"
      : "1-2 sentences, at most 50 words, because only a short summary is available";
  return `SECTION: ${item.sectionLabel} (category ${item.category})
SOURCE: ${item.source}
ORIGINAL TITLE: ${item.title}

SOURCE TEXT:
"""
${text}
"""

Return JSON: {"headline": string, ${lead ? '"deck": string, ' : ""}"summary": string}
- headline: newspaper style, at most 14 words, using words from the original title.
${lead ? "- deck: 1-2 sentences under 40 words.\n" : ""}- summary: ${length}.`;
}

/** The acknowledgement: a code check on one draft with the same rules as the final fact check. */
function acknowledge(
  draft: Record<string, unknown>,
  item: PlanItem,
  article: ArticleText
): { ok: true; headline: string; deck?: string; summary: string; trimmed: number } | { ok: false; reason: string } {
  const headline = typeof draft.headline === "string" ? draft.headline.replace(/\s+/g, " ").trim() : "";
  const rawSummary = typeof draft.summary === "string" ? draft.summary.trim() : "";
  const headlineWords = wordCount(headline);
  if (headlineWords < 3 || headlineWords > 18) return { ok: false, reason: "headline length" };

  const source = `${item.title}. ${article.text}`;
  const grounded = groundDraft(rawSummary, source);
  const lead = item.kind === "lead";
  const [minWords, maxWords] = article.source === "article" ? (lead ? [110, 340] : [60, 240]) : [10, 80];
  const words = wordCount(grounded.text);
  if (words < minWords || grounded.text.length < 55) {
    return { ok: false, reason: `too short after the check (${words} words, need ${minWords}; ${grounded.removed} unsupported sentence(s) cut)` };
  }

  // Keep whole paragraphs up to the ceiling instead of failing a good story for running long.
  let summary = grounded.text;
  if (words > maxWords) {
    const kept: string[] = [];
    let total = 0;
    for (const paragraph of grounded.text.split(/\n{2,}/)) {
      if (total + wordCount(paragraph) > maxWords && kept.length > 0) break;
      kept.push(paragraph);
      total += wordCount(paragraph);
    }
    summary = kept.join("\n\n");
  }

  let deck: string | undefined;
  if (lead) {
    const rawDeck = typeof draft.deck === "string" ? groundDraft(draft.deck, source).text : "";
    deck = rawDeck.length >= 20 ? rawDeck.slice(0, 300) : summary.split(/(?<=[.!?])\s+/)[0]?.slice(0, 300);
    if (!deck || deck.length < 20) deck = item.title.slice(0, 300);
  }
  return { ok: true, headline, deck, summary, trimmed: grounded.removed };
}

type Writer = { kind: "groq"; id: string; key: string } | { kind: "gemini"; id: string };

interface RunState {
  startedAt: number;
  /** Tokens spent per key in the last minute, so a lane paces itself instead of hitting a 429. */
  spent: Map<string, Array<{ at: number; tokens: number }>>;
  results: Map<string, Written>;
  rescue: Array<{ item: PlanItem; article?: ArticleText }>;
  dead: Set<string>;
  failed: Array<{ id: string; title: string; reason: string }>;
}

const overBudget = (state: RunState) => Date.now() - state.startedAt > WRITE_BUDGET_MS;

async function pace(state: RunState, keyId: string, estimate: number): Promise<void> {
  for (;;) {
    const now = Date.now();
    const window = (state.spent.get(keyId) ?? []).filter((entry) => now - entry.at < 60_000);
    state.spent.set(keyId, window);
    const used = window.reduce((sum, entry) => sum + entry.tokens, 0);
    if (used + estimate <= TPM_LIMIT || window.length === 0) return;
    const waitMs = 60_000 - (now - window[0].at) + 250;
    if (Date.now() + waitMs - state.startedAt > WRITE_BUDGET_MS + 20_000) throw new Error("out of time while pacing");
    logEvent("info", "printing.pacing", { key: keyId, used, waitMs });
    await wait(waitMs);
  }
}

/** One model call on the writer's own key (or Gemini), paced and with a short rate-limit wait. */
async function callWriter(state: RunState, writer: Writer, prompt: string): Promise<{ text: string; tokens: number }> {
  if (writer.kind === "gemini") {
    const text = await callGemini(prompt, { system: SYSTEM_PROMPT, json: true, kind: "generate", maxTokens: 1600 });
    return { text, tokens: 0 };
  }
  await pace(state, writer.id, Math.ceil((prompt.length + SYSTEM_PROMPT.length) / 3.6) + 900);
  for (let tries = 0; ; tries += 1) {
    try {
      const reply = await completeWithGroqKey(writer.key, SYSTEM_PROMPT, prompt, 1400);
      state.spent.set(writer.id, [...(state.spent.get(writer.id) ?? []), { at: Date.now(), tokens: reply.tokens }]);
      return reply;
    } catch (error) {
      const status = (error as { status?: number }).status;
      if (status === 401 || status === 403) throw new KeyRejected(`HTTP ${status}`);
      const waitMs = isRateLimitError(error) ? rateLimitWaitMs(error) : null;
      if (waitMs !== null && waitMs <= MAX_RATE_LIMIT_WAIT_MS && tries < 2 && !overBudget(state)) {
        logEvent("warn", "printing.rate_limited", { key: writer.id, waitMs });
        await wait(waitMs);
        continue;
      }
      throw error;
    }
  }
}

/** Draft, acknowledge, and try once more with the reason if the check failed. Throws when it cannot. */
async function writeStory(state: RunState, writer: Writer, item: PlanItem, article: ArticleText): Promise<Written> {
  const base = buildPrompt(item, article.text, article.source);
  let reason = "";
  for (let attempt = 1; attempt <= 2; attempt += 1) {
    const prompt = reason ? `${base}\n\nYour previous attempt was rejected: ${reason}. Stay closer to the source text.` : base;
    const reply = await callWriter(state, writer, prompt);
    let draft: Record<string, unknown>;
    try {
      draft = parseModelJsonValue(reply.text, "object") as Record<string, unknown>;
    } catch (error) {
      reason = `unreadable reply (${error instanceof Error ? error.message.slice(0, 80) : "parse error"})`;
      continue;
    }
    const checked = acknowledge(draft, item, article);
    if (checked.ok) {
      return {
        id: item.id,
        kind: item.kind,
        item,
        headline: checked.headline,
        deck: checked.deck,
        summary: checked.summary,
        textSource: article.source,
        evidenceText: `${item.title}. ${article.text}`,
        writtenBy: writer.id,
        tokens: reply.tokens,
        trimmed: checked.trimmed,
        attempts: attempt
      };
    }
    reason = checked.reason;
  }
  throw new Error(reason || "failed");
}

async function runLane(state: RunState, lane: GroqLane, items: PlanItem[]): Promise<void> {
  const writer: Writer = { kind: "groq", id: lane.id, key: lane.key };
  for (const [index, item] of items.entries()) {
    if (overBudget(state)) {
      logEvent("warn", "printing.budget_reached", { key: lane.id, skipped: items.length - index });
      return;
    }
    if (state.dead.has(lane.id)) {
      state.rescue.push({ item });
      continue;
    }
    const article = await fetchArticleText(item.url, item.snippet, MAX_TEXT_CHARS);
    try {
      const written = await writeStory(state, writer, item, article);
      state.results.set(item.id, written);
      logEvent("info", "printing.story_written", {
        key: lane.id,
        position: `${index + 1}/${items.length}`,
        id: item.id,
        section: item.sectionId,
        text: article.source,
        tokens: written.tokens,
        trimmed: written.trimmed,
        attempts: written.attempts
      });
    } catch (error) {
      if (error instanceof KeyRejected) {
        state.dead.add(lane.id);
        logEvent("error", "printing.key_rejected", { key: lane.id, remaining: items.length - index });
      } else {
        logEvent("warn", "printing.story_failed", { key: lane.id, id: item.id, reason: error instanceof Error ? error.message.slice(0, 200) : String(error) });
      }
      state.rescue.push({ item, article });
    }
  }
}

async function runRescue(state: RunState, geminiUsable: boolean): Promise<void> {
  if (state.rescue.length === 0) return;
  if (!geminiUsable) {
    for (const { item } of state.rescue) state.failed.push({ id: item.id, title: item.title, reason: "no rescue writer available" });
    logEvent("warn", "printing.no_rescue", { stories: state.rescue.length });
    return;
  }
  logEvent("warn", "printing.rescue", { stories: state.rescue.length, model: getGeminiModelName() });
  const writer: Writer = { kind: "gemini", id: "gemini-1" };
  for (const { item, article } of state.rescue) {
    if (overBudget(state)) {
      state.failed.push({ id: item.id, title: item.title, reason: "out of time" });
      continue;
    }
    try {
      const text = article ?? (await fetchArticleText(item.url, item.snippet, MAX_TEXT_CHARS));
      state.results.set(item.id, await writeStory(state, writer, item, text));
    } catch (error) {
      state.failed.push({ id: item.id, title: item.title, reason: error instanceof Error ? error.message.slice(0, 200) : String(error) });
    }
  }
}

/* -------------------------------------------------------------------------- */
/* Market brief                                                                */
/* -------------------------------------------------------------------------- */

/** One sentence from figures the written stories print. Empty when none: the fact check then uses its standard line. */
async function writeMarketBrief(state: RunState, writer: Writer | null, written: Written[]): Promise<string> {
  if (!writer) return "";
  const lines = written
    .map((story) => {
      const figures = story.summary.split(/(?<=[.!?])\s+/).filter((sentence) => /\$|\d+\s?(%|million|billion|trillion)/i.test(sentence));
      return figures.length ? `- ${story.headline}: ${figures.slice(0, 2).join(" ")}` : "";
    })
    .filter(Boolean)
    .slice(0, 14);
  if (lines.length === 0) return "";
  try {
    const reply = await callWriter(
      state,
      writer,
      `STORIES:\n${lines.join("\n")}\n\nWrite ONE sentence, under 220 characters, on money and markets in tech today, using only figures printed above. Return JSON: {"market_brief": string}`
    );
    const parsed = parseModelJsonValue(reply.text, "object") as { market_brief?: unknown };
    return typeof parsed.market_brief === "string" ? parsed.market_brief : "";
  } catch (error) {
    logEvent("warn", "printing.brief_failed", { error: error instanceof Error ? error.message.slice(0, 160) : String(error) });
    return "";
  }
}

/* -------------------------------------------------------------------------- */
/* The run                                                                     */
/* -------------------------------------------------------------------------- */

export interface PrintInput {
  startedAt: number;
  recentUrls: Set<string>;
  recentHeadlines: string[];
}

export interface PrintResult {
  raw: RawEdition;
  /** What the final fact check compares the stories with: the full text each was written from. */
  evidence: Map<string, EvidenceEntry>;
  allowedUrls: Set<string>;
  /** GitHub results the repo watch is built from. */
  githubResults: SearchResult[];
  /** Value for the edition's `model` field. */
  model: string;
  /** One line for the Slack notice. */
  summary: string;
}

export async function printEdition(input: PrintInput): Promise<PrintResult> {
  const { startedAt } = input;
  const keys = await discoverKeys();
  if (keys.groq.length === 0 && !keys.gemini) throw new Error("No usable API key: every Groq key is missing or rejected and Gemini is unavailable");

  const [candidates, githubResults] = await Promise.all([
    gatherCandidates(),
    fetchGithubRepos().catch((error) => {
      logEvent("warn", "printing.github_failed", { error: error instanceof Error ? error.message.slice(0, 160) : String(error) });
      return [] as SearchResult[];
    })
  ]);
  const { items, report } = planEdition(candidates, {
    perSection: PER_SECTION,
    minSection: Math.min(MIN_SECTION, PER_SECTION),
    recentUrls: input.recentUrls,
    recentHeadlines: input.recentHeadlines
  });
  if (items.length === 0) throw new Error("Nothing left to write after ranking the feeds");

  const lanes = splitIntoLanes(items, keys.groq.length);
  logEvent("info", "printing.planned", {
    stories: items.length,
    lanes: keys.groq.length ? lanes.map((lane, index) => `${keys.groq[index].id}:${lane.length}`).join(" ") : "gemini only",
    junk: report.junk,
    recent: report.recent,
    duplicates: report.duplicates,
    borrowed: report.borrowed,
    lead: items.find((item) => item.kind === "lead")?.title.slice(0, 80)
  });

  const state: RunState = { startedAt, spent: new Map(), results: new Map(), rescue: [], dead: new Set(), failed: [] };
  if (keys.groq.length === 0) state.rescue.push(...items.map((item) => ({ item })));
  await Promise.all(lanes.map((lane, index) => runLane(state, keys.groq[index], lane)));
  await runRescue(state, keys.gemini);

  const ordered = items.map((item) => state.results.get(item.id)).filter((story): story is Written => Boolean(story));
  let lead = ordered.find((story) => story.kind === "lead");
  const stories = ordered.filter((story) => story !== lead);
  // The lead failed: the best-ranked written story takes its place.
  if (!lead && stories.length > 0) lead = stories.shift();
  if (!lead || stories.length < MIN_STORIES_TO_PUBLISH) {
    throw new Error(`Only ${ordered.length} stories could be written (need a lead and at least ${MIN_STORIES_TO_PUBLISH} more). ${state.failed.slice(0, 3).map((f) => f.reason).join("; ")}`);
  }

  const briefWriter: Writer | null = keys.groq.find((lane) => !state.dead.has(lane.id))
    ? { kind: "groq", ...(keys.groq.find((lane) => !state.dead.has(lane.id)) as GroqLane) }
    : keys.gemini
      ? { kind: "gemini", id: "gemini-1" }
      : null;
  const marketBrief = await writeMarketBrief(state, briefWriter, [lead, ...stories]);

  const raw: RawEdition = {
    headline: {
      title: lead.headline,
      deck: lead.deck ?? lead.headline,
      body: lead.summary,
      category: lead.item.category,
      source: lead.item.source,
      url: lead.item.url
    },
    stories: stories.map((story) => ({
      headline: story.headline,
      summary: story.summary,
      category: story.item.category,
      source: story.item.source,
      url: story.item.url,
      section: story.item.sectionId
    })),
    repos: [],
    market_brief: marketBrief
  };

  // The fact check reads each story against the full text it was written from.
  const evidence = buildEvidenceIndex([{ topic: "OPEN SOURCE", query: "github", results: githubResults }]);
  for (const story of ordered) {
    evidence.set(story.item.url, {
      url: story.item.url,
      title: story.item.title,
      snippet: story.evidenceText,
      published: story.item.published ? new Date(story.item.published).toISOString() : undefined,
      kind: "article",
      detail: "high",
      text: story.evidenceText
    });
  }
  const allowedUrls = new Set([...items.map((item) => item.url), ...githubResults.map((result) => result.url)]);

  const rescued = ordered.filter((story) => story.writtenBy.startsWith("gemini")).length;
  const fullText = ordered.filter((story) => story.textSource === "article").length;
  const summary =
    `${ordered.length}/${items.length} written by ${keys.groq.length} Groq key(s)${rescued ? ` + ${rescued} Gemini rescue` : ""}; ` +
    `${fullText} from full articles, ${ordered.length - fullText} from snippets; ` +
    `${state.failed.length} not written${keys.rejected.length ? `; rejected keys: ${keys.rejected.join(", ")}` : ""}`;
  logEvent("info", "printing.done", { written: ordered.length, planned: items.length, fullText, rescued, failed: state.failed.length, hosts: new Set(ordered.map((s) => hostOf(s.item.url))).size });

  return {
    raw,
    evidence,
    allowedUrls,
    githubResults,
    model: rescued ? `${getGroqModelName()} + ${getGeminiModelName()} (rescue)` : getGroqModelName(),
    summary
  };
}
