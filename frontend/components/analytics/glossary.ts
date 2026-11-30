/**
 * Plain-language notes shown in the hover cards next to metrics and panels.
 * Keys are matched, case-insensitively, against panel ids and visible titles.
 */
export interface GlossaryEntry {
    /** Headline of the card. */
    title: string;
    /** What the number or panel is. */
    what: string;
    /** How it is counted or read. */
    how?: string;
    /** What counts as healthy, and what to do about a bad reading. */
    good?: string;
}

const ENTRIES: Record<string, GlossaryEntry> = {
    "page views": {
        title: "Page views",
        what: "Every time a reader opens a page of the paper.",
        how: "Counted when the page loads. Bots and Do Not Track visits are never stored.",
        good: "Compared with the previous period of the same length. Green is up 5% or more, yellow down 5–15%, orange down 15–30%, red down more than 30%."
    },
    "visitor-days": {
        title: "Visitor-days",
        what: "Distinct readers, counted once per UTC day.",
        how: "A reader who comes on three days counts as three visitor-days. Readers are an anonymous daily hash, never a profile.",
        good: "Rising visitor-days with flat page views means more people reading less each."
    },
    sessions: {
        title: "Sessions",
        what: "A visit: one reader's run of page views with gaps under 30 minutes.",
        how: "A session belongs to the source of its first page view.",
        good: "Fewer sessions than page views is normal: readers open several stories."
    },
    "completion rate": {
        title: "Completion rate",
        what: "Share of story reads that reached the end.",
        how: "A read counts as completed when the reader scrolls past about 90% of the story.",
        good: "A drop on a thin sample (marked with *) is noise. Watch it over a week."
    },
    shares: {
        title: "Shares",
        what: "Times a reader used the share menu or copied a link.",
        how: "Each share link is tagged, so the visits it brings in appear under Sources.",
        good: "Few shares is normal for a young paper. A story with many shares and few reads has a strong card but a weak page."
    },
    "repo clicks": {
        title: "Repo clicks",
        what: "Clicks on a repository card in The Repo Beat.",
        how: "Counted when a card's GitHub link is opened.",
        good: "A rough measure of how useful readers find the repo section."
    },
    traffic: {
        title: "Traffic",
        what: "Page views and visitors over time.",
        how: "Hourly for one or two days, daily up to a month, weekly beyond that. Triangles mark editions and your own notes.",
        good: "Look for spikes after an edition is printed and for days far below their weekday normal."
    },
    leaderboard: {
        title: "Edition leaderboard",
        what: "The editions that earned the most views in this range, ranked.",
        how: "Arrows compare each edition's rank, and its views, with the previous period of the same length.",
        good: "Green rows are rising, orange and red are falling fast. NEW means it was not ranked before."
    },
    editions: {
        title: "Editions",
        what: "How each printed edition performed, how long it stays alive, and how it was made.",
        good: "A healthy edition peaks within hours of printing and keeps a tail for a day or two."
    },
    "edition leaderboard": {
        title: "Edition leaderboard",
        what: "The editions that earned the most views in this range, ranked.",
        how: "Arrows compare each edition's rank, and its views, with the previous period of the same length.",
        good: "Green rows are rising, orange and red are falling fast. NEW means it was not ranked before."
    },
    "edition performance": {
        title: "Edition performance",
        what: "Views, readers and completion per edition.",
        good: "Low completion on a high-view edition means a good headline but a thin story."
    },
    "publish to peak": {
        title: "Publish to peak",
        what: "Views by hours since the edition was printed.",
        good: "A late peak means readers find the edition through search or shares, not the home page."
    },
    "pipeline health": {
        title: "Pipeline health",
        what: "The last 30 editions: model used, speed, stories and sources, and early readership.",
        good: "Orange and red cells mark a Gemini fallback, a thin edition or dropped stories."
    },
    stories: {
        title: "Stories",
        what: "The most read stories and editions, with a drill-down into one story."
    },
    sources: {
        title: "Sources",
        what: "Where sessions came from.",
        how: "Tagged links first, then the referring site, then the in-app browser. A session counts for the source of its first page view.",
        good: "A healthy mix has more than one strong source."
    },
    "social card click-through": {
        title: "Social card click-through",
        what: "Chat apps and social sites fetch a preview card when a link is pasted. This compares those fetches with real visits from shared links.",
        how: "Click-through is visits divided by previews for the same page. Each row shows the card that was served.",
        good: "Green is 8% or more, yellow 4–8%, orange 2–4%, red under 2%. A page needs 10 previews before it is judged."
    },
    "link previews vs visits": {
        title: "Link previews vs visits",
        what: "Chat apps and social sites fetch a preview card when a link is pasted. This compares those fetches with real visits.",
        good: "Many previews with few visits means the card is shown but not clicked."
    },
    visitors: { title: "Visitors", what: "Who came, from where, and on what device." },
    timing: { title: "Timing", what: "When readers show up, and which days were unusual." },
    "busiest hours": {
        title: "Busiest hours",
        what: "Page views by weekday and hour.",
        good: "Darker cells are busier. Publish or post just before the dark band."
    },
    "unusual days": {
        title: "Unusual days",
        what: "Days far from the same weekday's normal over the previous 8 weeks.",
        good: "Green is a high day. Red is a day far below normal. Days with a baseline under 10 views are never flagged."
    },
    audience: { title: "Audience", what: "Countries and devices of readers." },
    behavior: { title: "Behavior", what: "What readers do on the site: events, the funnel from visit to finish, and search." },
    "conversion funnel": {
        title: "Conversion funnel",
        what: "How many sessions reach each step, from landing to finishing a story.",
        good: "The widest drop between two steps is where readers leave."
    },
    health: { title: "Health", what: "Whether tracking works, what is broken, and what is live right now." },
    "core web vitals": {
        title: "Core Web Vitals",
        what: "How fast pages feel, measured in readers' browsers.",
        how: "The 75th percentile is the value three in four visits beat.",
        good: "Green meets Google's good threshold, yellow needs improvement, red is poor."
    },
    "tracking health": {
        title: "Tracking health",
        what: "Whether the tracker is still sending events.",
        good: "Hours with no events at times you normally have readers suggest it broke."
    },
    "404 pages": { title: "404 pages", what: "Missing pages that readers or crawlers hit.", good: "Many hits on one path means a broken link worth fixing." },
    production: {
        title: "Production",
        what: "What the edition pipeline costs, and how often the fact check had to step in.",
        good: "Dropped stories and low kept percentages show the fact check removing unsupported text."
    },
    tools: { title: "Tools", what: "Custom metrics, raw events, and AI help from Gemini." },
    export: { title: "Export", what: "Download raw events or rollups as CSV, or a full backup." },
    "chart notes": { title: "Chart notes", what: "Your own markers on the traffic chart: launches, outages, a post that went round." },
    "readers now": { title: "Readers now", what: "Sessions with activity in the last 30 minutes.", how: "Refreshes every 30 seconds." },
    "views today": {
        title: "Views today",
        what: "Page views since 00:00 UTC.",
        how: "The arrow projects today's total from the hours that have passed and compares it with yesterday.",
        good: "Before about 02:40 UTC there is too little data, so it shows steady."
    },
    "top story today": { title: "Top story today", what: "The most opened story since 00:00 UTC." }
};

export function glossaryFor(key: string | undefined): GlossaryEntry | null {
    if (!key) return null;
    return ENTRIES[key.trim().toLowerCase()] ?? null;
}
