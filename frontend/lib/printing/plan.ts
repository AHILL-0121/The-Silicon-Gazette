import { isAggregatorUrl, isStale } from "../evidence";
import { isPublicHttpUrl, parseFeed } from "../free-sources";
import { logEvent } from "../logger";
import { SECTION_DEFS } from "../sections";
import type { Category } from "../types";
import { SECTION_FEEDS, type FeedDef } from "./feeds";

/**
 * Gathering, ranking and splitting. Everything here is plain code: the models
 * never choose which stories are written, only how they are worded.
 */

const USER_AGENT = "TheSiliconGazette/1.0 (news aggregator)";
const FEED_TIMEOUT_MS = 8_000;
const FEED_MAX_BYTES = 2_000_000;
/** Newest items kept per feed before ranking (arXiv alone lists hundreds). */
const MAX_PER_FEED = 30;
/** One publisher may not fill a section. */
const MAX_PER_HOST_IN_SECTION = 2;

export interface Candidate {
  sectionId: string;
  title: string;
  url: string;
  /** The feed's own summary, already cleaned. */
  snippet: string;
  published: number | null;
  source: string;
  weight: number;
}

export interface PlanItem extends Candidate {
  /** s01, s02…: stable within a run, used for logging and resume. */
  id: string;
  kind: "lead" | "story";
  category: Category;
  sectionLabel: string;
  score: number;
}

async function fetchFeed(feed: FeedDef): Promise<{ items: ReturnType<typeof parseFeed>; error?: string }> {
  try {
    const response = await fetch(feed.url, {
      headers: { "User-Agent": USER_AGENT, Accept: "application/rss+xml, application/atom+xml, text/xml, */*" },
      signal: AbortSignal.timeout(FEED_TIMEOUT_MS),
      redirect: "follow"
    });
    if (!response.ok) return { items: [], error: `HTTP ${response.status}` };
    const text = await response.text();
    return { items: parseFeed(text.length > FEED_MAX_BYTES ? text.slice(0, FEED_MAX_BYTES) : text) };
  } catch (error) {
    return { items: [], error: error instanceof Error ? error.message : String(error) };
  }
}

/** Every section's feeds, fetched together. A feed that fails is skipped and logged. */
export async function gatherCandidates(): Promise<Candidate[]> {
  const jobs = SECTION_DEFS.flatMap((section) => (SECTION_FEEDS[section.id] ?? []).map((feed) => ({ section, feed })));
  const results = await Promise.all(jobs.map(async (job) => ({ ...job, ...(await fetchFeed(job.feed)) })));

  const candidates: Candidate[] = [];
  const failed: string[] = [];
  for (const { section, feed, items, error } of results) {
    if (error) failed.push(`${feed.name} (${error.slice(0, 40)})`);
    const fresh = items
      .filter((item) => !isStale(item.published_date) && !isAggregatorUrl(item.url) && isPublicHttpUrl(item.url))
      .map((item) => ({ item, time: Date.parse(item.published_date ?? "") }))
      .sort((a, b) => (Number.isNaN(b.time) ? 0 : b.time) - (Number.isNaN(a.time) ? 0 : a.time))
      .slice(0, MAX_PER_FEED);
    for (const { item, time } of fresh) {
      candidates.push({
        sectionId: section.id,
        title: item.title,
        // The canonical form, so it matches the URL the edition normalisation keeps.
        url: new URL(item.url).toString(),
        snippet: item.content,
        published: Number.isNaN(time) ? null : time,
        source: feed.name,
        weight: feed.weight
      });
    }
  }
  logEvent("info", "printing.gathered", { feeds: jobs.length, failed: failed.length, candidates: candidates.length });
  if (failed.length) logEvent("warn", "printing.feeds_failed", { feeds: failed.join("; ").slice(0, 500) });
  if (candidates.length === 0) throw new Error("No feed returned any usable article");
  return candidates;
}

/* -------------------------------------------------------------------------- */
/* Ranking                                                                     */
/* -------------------------------------------------------------------------- */

/** Titles that are not news: deals, podcasts, newsletters, link round-ups. */
const JUNK_TITLE =
  /\b(deals?|discounts?|sale|coupons?|cyber monday|black friday|podcast|newsletter|the download|webinar|sponsored|giveaway|weekly (?:round-?up|digest|recap)|security updates for|stable kernels? (?:released|updates?)|this week in)\b|^best .*\b(to buy|of 20\d\d)\b/i;

const titleWords = (title: string) => title.toLowerCase().replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();

function jaccard(a: string, b: string): number {
  const left = new Set(a.split(" "));
  const right = new Set(b.split(" "));
  let shared = 0;
  for (const word of left) if (right.has(word)) shared += 1;
  return shared / (left.size + right.size - shared || 1);
}

const TITLE_STOP = new Set("with from that this have will over into after about their more than amid says said".split(" "));

function significantWords(title: string): Set<string> {
  return new Set(titleWords(title).split(" ").filter((word) => word.length >= 4 && !TITLE_STOP.has(word)));
}

/** Two titles about the same event, even when two outlets word them differently. */
function sameEvent(a: string, b: string): boolean {
  if (jaccard(titleWords(a), titleWords(b)) >= 0.6) return true;
  const left = significantWords(a);
  const right = significantWords(b);
  let shared = 0;
  for (const word of left) if (right.has(word)) shared += 1;
  return shared >= 4 && shared / Math.min(left.size, right.size) >= 0.6;
}

/** Same page, however the feed tagged the link. */
export function normalizeUrl(url: string): string {
  try {
    const parsed = new URL(url);
    parsed.hash = "";
    for (const key of [...parsed.searchParams.keys()]) if (/^(utm_|ref$|source$)/i.test(key)) parsed.searchParams.delete(key);
    return parsed.toString();
  } catch {
    return url;
  }
}

function hostKey(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

function score(item: Candidate, now: number): number {
  const hours = item.published ? Math.abs(now - item.published) / 3_600_000 : 36;
  const recency = Math.exp(-hours / 30);
  const body = Math.min(item.snippet.length, 500) / 500;
  const title = item.title.split(/\s+/).length >= 5 ? 1 : 0.5;
  return Number((recency * 45 + item.weight * 20 + body * 20 + title * 15).toFixed(2));
}

export interface PlanOptions {
  perSection: number;
  /** A section with fewer picks than this borrows the best leftovers from the others. */
  minSection: number;
  /** URLs cited by editions of the past week. */
  recentUrls: Set<string>;
  /** Headlines of the last couple of editions. */
  recentHeadlines: string[];
  now?: number;
}

export interface PlanReport {
  candidates: number;
  junk: number;
  recent: number;
  duplicates: number;
  borrowed: number;
  perSection: Record<string, number>;
}

/**
 * Picks the day's stories. Junk, repeats and duplicates are dropped; the rest
 * are ranked by recency, source weight and how much text they carry; the top
 * N of each section are kept, and the best AI/tech/security story leads.
 */
export function planEdition(candidates: Candidate[], options: PlanOptions): { items: PlanItem[]; report: PlanReport } {
  const now = options.now ?? Date.now();
  const recent = new Set([...options.recentUrls].map(normalizeUrl));
  const report: PlanReport = { candidates: candidates.length, junk: 0, recent: 0, duplicates: 0, borrowed: 0, perSection: {} };

  const ranked = candidates.map((item) => ({ ...item, score: score(item, now) })).sort((a, b) => b.score - a.score);
  const seenUrls = new Set<string>();
  const kept: Array<Candidate & { score: number }> = [];
  for (const item of ranked) {
    const url = normalizeUrl(item.url);
    if (JUNK_TITLE.test(item.title)) {
      report.junk += 1;
    } else if (recent.has(url) || options.recentHeadlines.some((old) => sameEvent(item.title, old))) {
      report.recent += 1;
    } else if (seenUrls.has(url) || kept.some((other) => sameEvent(item.title, other.title))) {
      report.duplicates += 1;
    } else {
      seenUrls.add(url);
      kept.push(item);
    }
  }

  const picked: Array<Candidate & { score: number }> = [];
  const leftovers: Array<Candidate & { score: number }> = [];
  for (const section of SECTION_DEFS) {
    const pool = kept.filter((item) => item.sectionId === section.id);
    const perHost = new Map<string, number>();
    const chosen: typeof pool = [];
    for (const item of pool) {
      const host = hostKey(item.url);
      if (chosen.length < options.perSection && (perHost.get(host) ?? 0) < MAX_PER_HOST_IN_SECTION) {
        chosen.push(item);
        perHost.set(host, (perHost.get(host) ?? 0) + 1);
      } else {
        leftovers.push(item);
      }
    }
    picked.push(...chosen);
  }

  // A thin section borrows the best leftovers, filed under their own section.
  const count = (id: string) => picked.filter((item) => item.sectionId === id).length;
  const need = SECTION_DEFS.reduce((sum, section) => sum + Math.max(0, options.minSection - count(section.id)), 0);
  if (need > 0) {
    const extra = leftovers.sort((a, b) => b.score - a.score).slice(0, need);
    picked.push(...extra);
    report.borrowed = extra.length;
  }

  const categoryOf = new Map(SECTION_DEFS.map((section) => [section.id, section]));
  const leadPool = picked.filter((item) => ["AI", "TECH", "SECURITY"].includes(categoryOf.get(item.sectionId)!.category));
  const lead = [...(leadPool.length ? leadPool : picked)].sort((a, b) => b.score - a.score)[0];

  const ordered = lead ? [lead, ...picked.filter((item) => item !== lead)] : picked;
  const items: PlanItem[] = ordered.map((item, index) => {
    const section = categoryOf.get(item.sectionId)!;
    return {
      ...item,
      id: `s${String(index + 1).padStart(2, "0")}`,
      kind: item === lead ? "lead" : "story",
      category: section.category,
      sectionLabel: section.label
    };
  });
  for (const item of items) report.perSection[item.sectionId] = (report.perSection[item.sectionId] ?? 0) + 1;
  return { items, report };
}

/**
 * Deals the stories across `laneCount` writers, round-robin by section so every
 * writer gets a mix, and in rank order so that a run cut short by the clock
 * loses the lowest-ranked stories. The remainder goes to the first lanes
 * (15 ÷ 3 = 5,5,5; 14 ÷ 3 = 5,5,4). The lead is first in lane one.
 */
export function splitIntoLanes<T extends { sectionId: string; kind: string }>(items: T[], laneCount: number): T[][] {
  const lanes: T[][] = Array.from({ length: laneCount }, () => []);
  if (laneCount === 0) return lanes;
  const bySection = new Map<string, T[]>();
  for (const item of items) {
    const queue = bySection.get(item.sectionId) ?? [];
    queue.push(item);
    bySection.set(item.sectionId, queue);
  }
  const ordered: T[] = [];
  const queues = [...bySection.values()];
  while (queues.some((queue) => queue.length > 0)) {
    for (const queue of queues) {
      const next = queue.shift();
      if (next) ordered.push(next);
    }
  }
  ordered.sort((a, b) => (a.kind === "lead" ? -1 : b.kind === "lead" ? 1 : 0));
  ordered.forEach((item, index) => lanes[index % laneCount].push(item));
  return lanes;
}
