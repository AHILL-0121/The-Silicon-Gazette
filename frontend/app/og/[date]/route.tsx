import { NextResponse, type NextRequest } from "next/server";

import { compareEditionDate, formatDisplayDate, isValidEditionDate, toEditionDate } from "@/lib/date";
import { readEditionView } from "@/lib/edition-service";
import { CATEGORY_LABELS } from "@/lib/edition-view";
import { CARD_CACHE, FALLBACK_CARD_PATH, parseTheme, renderCard } from "@/lib/og-card";

/**
 * Social card for one edition: that day's lead story. `?theme=light` draws
 * the light version; dark is the default.
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ date: string }> }) {
  const { date } = await params;
  const fallback = () => NextResponse.redirect(new URL(FALLBACK_CARD_PATH, request.url), { status: 302, headers: { "Cache-Control": "public, s-maxage=600" } });

  const today = toEditionDate();
  if (!isValidEditionDate(date) || compareEditionDate(date, today) > 0) return fallback();

  const loaded = await readEditionView(date).catch(() => null);
  if (!loaded) return fallback();

  const { edition, view } = loaded;
  const count = view.stories.length + 1;
  return renderCard(
    {
      chip: "Lead story",
      kicker: `${CATEGORY_LABELS[view.lead.category]} · ${count} stories`,
      headline: view.lead.title,
      dateline: formatDisplayDate(date),
      issue: edition.issue_num,
      footer: [view.lead.sourceLabel, `${view.lead.readMinutes} min read`]
    },
    parseTheme(request.nextUrl.searchParams.get("theme")),
    date === today ? CARD_CACHE.today : CARD_CACHE.past
  );
}
