import { NextResponse } from "next/server";

import { isOkSession, requireAnalyticsSession } from "@/lib/analytics/session";

import { GET as events } from "../events/route";
import { GET as sources } from "../sources/route";
import { GET as storage } from "../storage/route";
import { GET as summary } from "../summary/route";
import { GET as timeseries } from "../timeseries/route";
import { GET as top } from "../top/route";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

type Part = { status: number; body: unknown };
type Handler = (req: Request) => Promise<Response>;

const TOP_KINDS = new Set(["editions", "stories", "paths", "referrers", "countries", "devices"]);

/**
 * One request for the whole dashboard load, instead of eleven. Each section
 * still goes through its own route handler (and its own validation), and
 * reports its own status, so one failing query only breaks its own card.
 */
export async function GET(req: Request) {
    const check = await requireAnalyticsSession(req);
    if (!isOkSession(check)) return check;

    const url = new URL(req.url);
    const shared = new URLSearchParams(url.searchParams);
    const kinds = (shared.get("kinds") ?? "").split(",").filter((kind) => TOP_KINDS.has(kind));
    const granularity = shared.get("granularity");
    shared.delete("kinds");
    shared.delete("granularity");

    const call = async (handler: Handler, path: string, extra: Record<string, string> = {}): Promise<Part> => {
        const target = new URL(path, url.origin);
        shared.forEach((value, key) => target.searchParams.set(key, value));
        for (const [key, value] of Object.entries(extra)) target.searchParams.set(key, value);
        try {
            const res = await handler(new Request(target, { headers: req.headers }));
            return { status: res.status, body: await res.json().catch(() => null) };
        } catch {
            return { status: 500, body: null };
        }
    };

    const [summaryPart, timeseriesPart, eventsPart, sourcesPart, storagePart, topParts] = await Promise.all([
        call(summary, "/api/analytics/summary"),
        call(timeseries, "/api/analytics/timeseries", granularity ? { granularity } : {}),
        call(events, "/api/analytics/events"),
        call(sources, "/api/analytics/sources"),
        call(storage, "/api/analytics/storage"),
        Promise.all(kinds.map((kind) => call(top, "/api/analytics/top", { kind })))
    ]);

    const parts = { summary: summaryPart, timeseries: timeseriesPart, events: eventsPart, sources: sourcesPart, storage: storagePart, top: topParts };
    const allOk = [summaryPart, timeseriesPart, eventsPart, sourcesPart, storagePart, ...topParts].every(
        (part) => part.status >= 200 && part.status < 300
    );

    // Only a fully successful load may be reused by the browser (filter toggles
    // back and forth); a partial failure must be refetched by "Retry".
    return NextResponse.json(parts, {
        headers: { "Cache-Control": allOk ? "private, max-age=30" : "no-store" }
    });
}
