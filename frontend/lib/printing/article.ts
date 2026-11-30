import { decodeEntities, isPublicHttpUrl } from "../free-sources";

/**
 * Full article text for one story. Many sites block bots, sit behind a
 * paywall or render with JavaScript; then the feed snippet is used instead and
 * the story is written short.
 */

const FETCH_TIMEOUT_MS = 10_000;
const MAX_HTML_BYTES = 1_500_000;
/** Below this the page had no real article text (a paywall, a cookie wall, a shell). */
const MIN_ARTICLE_CHARS = 600;

export interface ArticleText {
  text: string;
  source: "article" | "snippet";
  /** Why the snippet was used, or how much text was read. For the logs. */
  note: string;
}

const BOILERPLATE = /(cookie|subscribe|sign up|newsletter|all rights reserved|privacy policy|follow us|share this|read more|advertisement)/i;
const BLOCKED = /enable javascript|verify you are human|captcha|access denied|are you a robot|subscribe to (continue|read)|sign in to (continue|read)/i;

function stripTags(html: string): string {
  return decodeEntities(html.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
}

/** The paragraphs of the page's main article, boilerplate removed. */
export function extractArticleText(html: string): string {
  const cleaned = html
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<(script|style|noscript|svg|iframe|nav|header|footer|aside|form|figure)[\s\S]*?<\/\1>/gi, " ");
  const largest = (tag: string): string | undefined =>
    [...cleaned.matchAll(new RegExp(`<${tag}[\\s>][\\s\\S]*?</${tag}>`, "gi"))].map((match) => match[0]).sort((a, b) => b.length - a.length)[0];
  const region = largest("article") ?? largest("main") ?? cleaned;
  return [...region.matchAll(/<p[\s>][\s\S]*?<\/p>/gi)]
    .map((match) => stripTags(match[0]))
    .filter((paragraph) => paragraph.length >= 50 && !BOILERPLATE.test(paragraph))
    .join("\n\n");
}

async function readCapped(response: Response): Promise<string> {
  const reader = response.body?.getReader();
  if (!reader) return (await response.text()).slice(0, MAX_HTML_BYTES);
  const decoder = new TextDecoder();
  let text = "";
  while (text.length < MAX_HTML_BYTES) {
    const { done, value } = await reader.read();
    if (done) break;
    text += decoder.decode(value, { stream: true });
  }
  await reader.cancel().catch(() => undefined);
  return text;
}

export async function fetchArticleText(url: string, snippet: string, maxChars: number): Promise<ArticleText> {
  const fallback = (note: string): ArticleText => ({ text: snippet, source: "snippet", note });
  if (!isPublicHttpUrl(url)) return fallback("not a public URL");
  try {
    const response = await fetch(url, {
      headers: { "User-Agent": "Mozilla/5.0 (compatible; TheSiliconGazette/1.0)", Accept: "text/html,application/xhtml+xml" },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      redirect: "follow"
    });
    if (!isPublicHttpUrl(response.url || url)) return fallback("redirected to a non-public address");
    if (!response.ok) return fallback(`blocked (HTTP ${response.status})`);
    if (!(response.headers.get("content-type") ?? "").includes("html")) return fallback("not HTML");
    const html = await readCapped(response);
    const text = extractArticleText(html);
    if (text.length < MIN_ARTICLE_CHARS) {
      return fallback(BLOCKED.test(html.slice(0, 20_000)) ? "paywall or bot wall" : `too little text (${text.length} chars)`);
    }
    return { text: text.slice(0, maxChars), source: "article", note: `${text.length} chars` };
  } catch (error) {
    return fallback(error instanceof Error && error.name === "TimeoutError" ? "timeout" : "fetch failed");
  }
}
