import type { NextRequest } from "next/server";

import { computeIssueNumber, formatDisplayDate, toEditionDate } from "@/lib/date";
import { CARD_CACHE, parseTheme, renderCard } from "@/lib/og-card";
import { SITE_TAGLINE } from "@/lib/site";

/**
 * The site-wide social card, for the home page and for any page that has no
 * card of its own (an unknown date or story falls back here).
 */
export async function GET(request: NextRequest) {
  const today = toEditionDate();
  return renderCard(
    {
      chip: "Daily edition",
      headline: SITE_TAGLINE,
      dateline: formatDisplayDate(today),
      issue: computeIssueNumber(today),
      footer: ["AI, tech and open source", "A new edition every day"]
    },
    parseTheme(request.nextUrl.searchParams.get("theme")),
    CARD_CACHE.today
  );
}
