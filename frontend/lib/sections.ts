import type { Category } from "./types";

/**
 * The sections of the paper. A story is printed in the section its writer was
 * assigned (`story.section`); editions printed before sections existed carry
 * only a category, and fall back to the first section of that category.
 *
 * Ids of the first five sections are unchanged so old #section links keep working.
 */
export interface SectionDef {
  id: string;
  label: string;
  kicker: string;
  /** The category stories of this section are filed under. */
  category: Category;
}

export const SECTION_DEFS: SectionDef[] = [
  { id: "machine-intelligence", label: "Machine Intelligence", kicker: "Models, labs and the products built on them", category: "AI" },
  { id: "ai-research", label: "AI Research", kicker: "Papers, benchmarks and notes from the labs", category: "AI" },
  { id: "tech-platforms", label: "Tech & Platforms", kicker: "Products, platforms and the companies behind them", category: "TECH" },
  { id: "hardware", label: "Hardware & Systems", kicker: "Chips, devices and the cost of a watt", category: "HARDWARE" },
  { id: "dev-cloud", label: "Dev & Cloud", kicker: "Developer tools, infrastructure and the cloud", category: "TECH" },
  { id: "markets-funding", label: "Markets & Funding", kicker: "Capital, deals and momentum", category: "STARTUP" },
  { id: "open-source", label: "Open Source", kicker: "Community releases and the projects that matter", category: "OPEN SOURCE" },
  { id: "security-policy", label: "Security & Policy", kicker: "Threats, privacy and governance", category: "SECURITY" }
];

const BY_ID = new Map(SECTION_DEFS.map((section) => [section.id, section]));

export function isSectionId(value: unknown): value is string {
  return typeof value === "string" && BY_ID.has(value);
}

/** The section a story is printed in. */
export function sectionIdFor(story: { section?: string; category: Category }): string {
  if (isSectionId(story.section)) return story.section;
  return SECTION_DEFS.find((section) => section.category === story.category)?.id ?? SECTION_DEFS[2].id;
}
