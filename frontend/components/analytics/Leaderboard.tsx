"use client";

import { previousRange } from "@/lib/analytics/range";
import { SEVERITY_CLASSES, trendSeverity, type Severity } from "@/lib/analytics/severity";

import { Async, qs, useApi, useCell, useDash } from "./ui";

interface TopRow { label: string; views: number; visitors: number }

/** "Mon 30 Nov" from an edition date. */
function editionName(date: string): string {
    return new Date(`${date}T00:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
}

/**
 * The editions that earned the most views in the range, ranked, with the move
 * in rank and views against the previous period of the same length.
 */
export function EditionLeaderboard() {
    const { from, to } = useDash();
    const cell = useCell();
    const before = previousRange(from, to);
    const current = useApi<TopRow[]>(`/api/analytics/top?${qs({ from, to, kind: "editions", limit: 10 })}`);
    const previous = useApi<TopRow[]>(`/api/analytics/top?${qs({ from: before.from, to: before.to, kind: "editions", limit: 50 })}`);

    return (
        <Async api={current} rows={5}>
            {(rows) => {
                if (rows.length === 0) return <p className="py-3 text-sm text-muted">No edition has been read in this range yet.</p>;
                const prior = new Map((previous.data ?? []).map((row, index) => [row.label, { views: row.views, rank: index + 1 }]));
                const max = Math.max(...rows.map((row) => row.views), 1);
                return (
                    <ol className="space-y-1.5">
                        {rows.map((row, index) => {
                            const rank = index + 1;
                            const was = prior.get(row.label);
                            const waiting = previous.loading && !previous.data;
                            const isNew = !waiting && !was;
                            const percent = was && was.views > 0 ? ((row.views - was.views) / was.views) * 100 : null;
                            const small = was ? Math.max(row.views, was.views) < 20 : row.views < 20;
                            const severity: Severity = isNew || waiting ? "neutral" : trendSeverity(percent, small);
                            const sev = SEVERITY_CLASSES[severity];
                            const moved = was ? was.rank - rank : 0;
                            return (
                                <li key={row.label} className={`grid grid-cols-[2rem_4.25rem_1fr_auto] items-center gap-3 rounded-xl border bg-paper/60 px-3 ${cell.py} ${sev.border}`}>
                                    <span className="font-display text-2xl leading-none text-muted tabular-nums">{rank}</span>
                                    <span
                                        className={`label inline-flex items-center justify-center rounded-full px-2 py-1 ${isNew ? "bg-ink text-paper" : moved > 0 ? SEVERITY_CLASSES.good.chip : moved < 0 ? sev.chip : "bg-rule text-muted"}`}
                                        title={isNew ? "Not in the previous period's ranking" : was ? `Was rank ${was.rank} in the previous period` : undefined}
                                    >
                                        {waiting ? "…" : isNew ? "New" : moved > 0 ? `▲ ${moved}` : moved < 0 ? `▼ ${-moved}` : "–"}
                                    </span>
                                    <div className="min-w-0">
                                        <a href={`/gazette/${row.label}`} target="_blank" rel="noopener noreferrer"
                                            className="block truncate font-display text-base leading-tight hover:text-signal-text">
                                            {editionName(row.label)} <span className="font-sans text-xs text-muted">{row.label}</span>
                                        </a>
                                        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-rule/60" aria-hidden="true">
                                            <div className={`h-full rounded-full ${sev.bar}`} style={{ width: `${(row.views / max) * 100}%` }} />
                                        </div>
                                    </div>
                                    <div className="text-right">
                                        <div className="font-display text-xl leading-none tabular-nums">{row.views.toLocaleString()}</div>
                                        <div className={`mt-1 text-xs font-medium tabular-nums ${sev.text}`}>
                                            {percent === null ? (isNew ? "new entry" : "no baseline") : `${percent > 0 ? "▲ +" : percent < 0 ? "▼ " : ""}${percent.toFixed(0)}%${small ? " *" : ""}`}
                                        </div>
                                    </div>
                                </li>
                            );
                        })}
                        <li className="pt-1 text-xs text-muted">
                            Rank arrows and percentages compare with the previous period of the same length. * means fewer than 20 views, so treat it as noise. Bars are green when rising, yellow, orange or red when falling.
                        </li>
                    </ol>
                );
            }}
        </Async>
    );
}
