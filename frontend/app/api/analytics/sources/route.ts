import { parseFilters } from "@/lib/analytics/filters";
import { NextResponse } from "next/server";
import { z } from "zod";

import { isOkSession, requireAnalyticsSession } from "@/lib/analytics/session";
import { querySources } from "@/lib/analytics/queries";

export const dynamic = "force-dynamic";
export const maxDuration = 15;

const querySchema = z.object({
    from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
});

export async function GET(req: Request) {
    const check = await requireAnalyticsSession(req);
    if (!isOkSession(check)) return check;

    const { searchParams } = new URL(req.url);
    const parsed = querySchema.safeParse({
        from: searchParams.get("from"),
        to: searchParams.get("to")
    });

    if (!parsed.success) {
        return NextResponse.json({ error: "Invalid parameters" }, { status: 400 });
    }

    const data = await querySources(parsed.data.from, parsed.data.to, parseFilters(searchParams));
    return NextResponse.json(data, { headers: { "Cache-Control": "no-store" } });
}
