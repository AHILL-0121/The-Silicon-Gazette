import { NextResponse, type NextRequest } from "next/server";

import { formatDisplayDate, toEditionDate } from "@/lib/date";
import { CATEGORY_LABELS } from "@/lib/edition-view";
import { CARD_CACHE, FALLBACK_CARD_PATH, parseTheme, renderCard } from "@/lib/og-card";
import { lookupStory } from "@/lib/story-lookup";

/** Social card for one story. `?theme=light` draws the light version. */
export async function GET(request: NextRequest, { params }: { params: Promise<{ date: string; slug: string }> }) {
  const { date, slug } = await params;
  const loaded = await lookupStory(date, slug).catch(() => null);
  if (loaded?.kind !== "ok") return NextResponse.redirect(new URL(FALLBACK_CARD_PATH, request.url), { status: 302, headers: { "Cache-Control": "public, s-maxage=600" } });

  const { edition, story } = loaded;
  return renderCard(
    {
      chip: CATEGORY_LABELS[story.category],
      headline: story.headline,
      dateline: formatDisplayDate(date),
      issue: edition.issue_num,
      footer: [story.sourceLabel, `${story.readMinutes} min read`]
    },
    parseTheme(request.nextUrl.searchParams.get("theme")),
    date === toEditionDate() ? CARD_CACHE.today : CARD_CACHE.past
  );
}
