export const SITE_NAME = "The Silicon Gazette";
export const SITE_TAGLINE = "All the code that's fit to print.";
export const SITE_DESCRIPTION = "A daily broadsheet of AI, tech and open-source news. All the code that's fit to print.";

/** The site-wide social card, drawn on request by app/og/route.tsx (1200×630). */
export const SOCIAL_IMAGE = {
  url: "/og",
  width: 1200,
  height: 630,
  alt: "The Silicon Gazette: AI, tech and open source, a daily edition. All the code that's fit to print."
};

/** Card drawn for one edition (`/og/2026-11-30`) or story (`/og/2026-11-30/<slug>`). */
export function dynamicSocialImage(path: string, alt: string) {
  return { url: path, width: SOCIAL_IMAGE.width, height: SOCIAL_IMAGE.height, alt };
}

/**
 * Absolute origin used for canonical URLs, social images, the sitemap and
 * structured data. `NEXT_PUBLIC_BASE_URL` wins; on Vercel the production
 * domain (or the deployment URL for previews) is used when it's unset, so
 * production never advertises localhost.
 */
export function siteUrl(): string {
  const explicit = process.env.NEXT_PUBLIC_BASE_URL?.trim();
  if (explicit) return explicit.replace(/\/+$/, "");
  if (process.env.VERCEL_ENV === "production" && process.env.VERCEL_PROJECT_PRODUCTION_URL) {
    return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
  }
  if (process.env.VERCEL_URL) return `https://${process.env.VERCEL_URL}`;
  return "http://localhost:3000";
}

export function absoluteUrl(path: string): string {
  return new URL(path, `${siteUrl()}/`).toString();
}
