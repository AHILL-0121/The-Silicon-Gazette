/**
 * One scale for "how worried should I be" across the dashboard:
 *   good (green) · watch (yellow) · warn (orange) · bad (cherry red) · neutral (grey)
 * Colour is never the only cue: components pair it with an arrow or a word.
 */
export type Severity = "good" | "watch" | "warn" | "bad" | "neutral";

/** Literal class names so Tailwind can see them. */
export const SEVERITY_CLASSES: Record<Severity, { chip: string; text: string; bar: string; dot: string; border: string; word: string }> = {
    good: { chip: "bg-ok/15 text-ok-text", text: "text-ok-text", bar: "bg-ok", dot: "bg-ok", border: "border-ok/40", word: "Good" },
    watch: { chip: "bg-watch/15 text-watch-text", text: "text-watch-text", bar: "bg-watch", dot: "bg-watch", border: "border-watch/40", word: "Watch" },
    warn: { chip: "bg-warn/15 text-warn-text", text: "text-warn-text", bar: "bg-warn", dot: "bg-warn", border: "border-warn/40", word: "Concern" },
    bad: { chip: "bg-signal/15 text-signal-text", text: "text-signal-text", bar: "bg-signal", dot: "bg-signal", border: "border-signal/40", word: "Bad" },
    neutral: { chip: "bg-rule text-muted", text: "text-muted", bar: "bg-rule", dot: "bg-muted", border: "border-rule", word: "Steady" }
};

/**
 * Severity of a change against a comparison period, for a metric where more is better.
 * `percent` is null when there is no baseline; `small` marks a sample too thin to trust.
 */
export function trendSeverity(percent: number | null, small = false): Severity {
    if (percent === null || small) return "neutral";
    if (percent >= 5) return "good";
    if (percent > -5) return "neutral";
    if (percent > -15) return "watch";
    if (percent > -30) return "warn";
    return "bad";
}

/** For a count where more is worse (errors, 404s, dropped stories): none is good, a few is yellow. */
export function lowerIsBetter(count: number, warnAt = 5, badAt = 20): Severity {
    if (count <= 0) return "good";
    if (count < warnAt) return "watch";
    if (count < badAt) return "warn";
    return "bad";
}

/** Share of a limit used (storage, API credits): higher is worse. */
export function usageSeverity(usedPct: number): Severity {
    if (usedPct >= 95) return "bad";
    if (usedPct >= 85) return "warn";
    if (usedPct >= 70) return "watch";
    return "good";
}

/**
 * Today so far against yesterday, adjusted for how much of the UTC day has passed.
 * Returns the projected change in percent, or null while it is too early to say.
 */
export function paceChange(todaySoFar: number, yesterdayTotal: number, now = new Date()): number | null {
    const elapsed = (now.getUTCHours() * 60 + now.getUTCMinutes()) / 1440;
    if (elapsed < 0.1 || yesterdayTotal < 20) return null;
    const projected = todaySoFar / elapsed;
    return ((projected - yesterdayTotal) / yesterdayTotal) * 100;
}
