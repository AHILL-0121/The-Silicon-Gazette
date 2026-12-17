"use client";

import { useEffect, useState } from "react";

import { SEVERITY_CLASSES, paceChange, trendSeverity, type Severity } from "@/lib/analytics/severity";

import { Info } from "./Info";
import { useDash } from "./ui";

interface DaySummary { views: number; visitors: number; sessions: number; shares: number; completionRate: number }
interface SummaryData { current: DaySummary; previous: DaySummary }
interface TopRow { label: string; views: number }


function dayOffset(days: number): string {
    const d = new Date();
    d.setUTCDate(d.getUTCDate() + days);
    return d.toISOString().slice(0, 10);
}

/** "smart-contact-lenses-and-bandages" → "Smart contact lenses and bandages". */
function slugTitle(slug: string): string {
    const words = slug.replace(/-/g, " ");
    return words.charAt(0).toUpperCase() + words.slice(1);
}

function Cell({ term, label, value, unit, detail, severity, pulse, infoAlign = "left" }: {
    term: string;
    label: string;
    value: React.ReactNode;
    /** Small text after the value ("views"), kept off the big numeral. */
    unit?: string;
    detail: React.ReactNode;
    severity?: Severity;
    pulse?: boolean;
    infoAlign?: "left" | "right";
}) {
    const sev = SEVERITY_CLASSES[severity ?? "neutral"];
    return (
        <div className="relative flex min-w-0 flex-col gap-1 bg-surface px-3.5 py-3 first:rounded-bl-2xl last:rounded-br-2xl max-lg:last:col-span-2 sm:gap-1.5 sm:px-5 sm:py-4 max-lg:last:rounded-bl-2xl">
            <span aria-hidden="true" className={`absolute inset-y-4 left-0 w-1 rounded-r-full ${sev.bar}`} />
            <span className="label flex items-center gap-2">
                {pulse && <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-signal motion-reduce:animate-none" aria-hidden="true" />}
                {label}
                <Info term={term} align={infoAlign} />
            </span>
            <span className="min-w-0 font-display text-2xl leading-none sm:text-[1.75rem] tabular-nums">
                {value}
                {unit && <span className="ml-1.5 font-sans text-sm font-medium text-muted">{unit}</span>}
            </span>
            <span className={`line-clamp-3 min-h-[2rem] text-xs font-medium leading-4 ${sev.text}`}>{detail}</span>
        </div>
    );
}

/**
 * Today so far, in one strip: who is reading now, how the day is pacing
 * against yesterday, and what is winning. Always the current UTC day, whatever
 * range the rest of the dashboard shows, and unaffected by the filters.
 */
export function GlanceStrip({ liveNow }: { liveNow: number | null }) {
    const { token } = useDash();
    const [data, setData] = useState<{ summary: SummaryData; top: TopRow | null } | null>(null);
    const [failed, setFailed] = useState(false);

    useEffect(() => {
        let cancelled = false;
        const get = async (path: string) => {
            const res = await fetch(path, { headers: { Authorization: `Bearer ${token}` } });
            if (!res.ok) throw new Error(String(res.status));
            return res.json();
        };
        const load = async () => {
            const today = dayOffset(0);
            try {
                const [summary, top] = await Promise.all([
                    get(`/api/analytics/summary?from=${today}&to=${today}`) as Promise<SummaryData>,
                    get(`/api/analytics/top?from=${today}&to=${today}&kind=stories&limit=1`) as Promise<TopRow[]>
                ]);
                if (!cancelled) {
                    setData({ summary, top: top[0] ?? null });
                    setFailed(false);
                }
            } catch {
                if (!cancelled) setFailed(true);
            }
        };
        load();
        // No polling: refresh when the tab becomes visible again.
        const onVisible = () => {
            if (document.visibilityState === "visible") load();
        };
        document.addEventListener("visibilitychange", onVisible);
        return () => {
            cancelled = true;
            document.removeEventListener("visibilitychange", onVisible);
        };
    }, [token]);

    if (failed && !data) return null;
    if (!data) {
        return <div className="h-[6.5rem] animate-pulse rounded-2xl border border-rule bg-surface motion-reduce:animate-none" role="status" aria-label="Loading today" />;
    }

    const { current, previous } = data.summary;
    const viewsPace = paceChange(current.views, previous.views);
    const visitorsPace = paceChange(current.visitors, previous.visitors);
    const arrow = (value: number | null) => (value === null ? "" : value > 0 ? "▲ " : value < 0 ? "▼ " : "");
    const paceText = (value: number | null, yesterday: number) => {
        if (value !== null) return `${arrow(value)}on pace for ${value >= 0 ? "+" : ""}${Math.round(value)}% vs yesterday (${yesterday.toLocaleString()})`;
        // Two different reasons for having nothing to compare: say which one.
        return yesterday < 20
            ? `Yesterday had only ${yesterday.toLocaleString()}, too few to compare`
            : `Too early in the day to project · yesterday ${yesterday.toLocaleString()}`;
    };

    const completion = current.completionRate;
    const completionDelta = previous.completionRate > 0 && current.sessions >= 10 ? completion - previous.completionRate : null;

    return (
        <section aria-label="Today at a glance" className="rounded-2xl border border-rule bg-surface">
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 rounded-t-2xl border-b border-rule bg-surface px-3.5 py-2.5 sm:px-5">
                <h2 className="label flex items-center gap-2 text-ink">
                    <span className="h-1.5 w-1.5 rounded-full bg-signal" aria-hidden="true" />
                    Today at a glance
                </h2>
                <span className="label normal-case sm:uppercase">UTC day · updates every minute</span>
            </div>
            <div className="grid grid-cols-2 gap-px bg-rule lg:grid-cols-5">
                <Cell
                    term="readers now"
                    label="Readers now"
                    pulse={liveNow !== null && liveNow > 0}
                    value={liveNow ?? "–"}
                    unit={liveNow === 1 ? "reader" : "readers"}
                    detail="active in the last 30 minutes"
                    severity={liveNow !== null && liveNow > 0 ? "good" : "neutral"}
                />
                <Cell
                    term="views today"
                    label="Views today"
                    value={current.views.toLocaleString()}
                    unit={current.views === 1 ? "view" : "views"}
                    detail={paceText(viewsPace, previous.views)}
                    severity={trendSeverity(viewsPace, viewsPace === null)}
                />
                <Cell
                    term="visitor-days"
                    label="Visitors today"
                    value={current.visitors.toLocaleString()}
                    unit={current.visitors === 1 ? "visitor" : "visitors"}
                    detail={paceText(visitorsPace, previous.visitors)}
                    infoAlign="left"
                    severity={trendSeverity(visitorsPace, visitorsPace === null)}
                />
                <Cell
                    term="completion rate"
                    label="Finish rate"
                    value={current.sessions >= 10 ? `${completion}%` : "–"}
                    infoAlign="right"
                    detail={
                        completionDelta === null
                            ? "Needs 10 sessions today to show"
                            : `${arrow(completionDelta)}${completionDelta >= 0 ? "+" : ""}${completionDelta.toFixed(0)} pts vs yesterday`
                    }
                    severity={completionDelta === null ? "neutral" : trendSeverity(completionDelta * 2)}
                />
                <Cell
                    term="top story today"
                    label="Top story today"
                    value={data.top ? data.top.views.toLocaleString() : "–"}
                    unit={data.top ? (data.top.views === 1 ? "view" : "views") : undefined}
                    infoAlign="right"
                    detail={data.top ? slugTitle(data.top.label) : "No story read yet today"}
                    severity={data.top ? "good" : "neutral"}
                />
            </div>
        </section>
    );
}
