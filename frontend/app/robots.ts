import type { MetadataRoute } from "next";

import { siteUrl } from "@/lib/site";

/**
 * Crawlers that only consume bandwidth and function time. Search engines and
 * the social-card fetchers (Twitterbot, facebookexternalhit, ...) stay allowed.
 * /og/ is deliberately not disallowed: link previews need those images.
 */
const BLOCKED_BOTS = [
  "GPTBot",
  "ClaudeBot",
  "anthropic-ai",
  "CCBot",
  "Bytespider",
  "PerplexityBot",
  "Amazonbot",
  "Google-Extended",
  "Applebot-Extended",
  "meta-externalagent",
  "meta-webindexer",
  "DuckAssistBot",
  "Diffbot",
  "ImagesiftBot",
  "Timpibot",
  "omgili",
  "PetalBot",
  "SemrushBot",
  "AhrefsBot",
  "MJ12bot",
  "DotBot"
];

export default function robots(): MetadataRoute.Robots {
  const baseUrl = siteUrl();

  return {
    rules: [
      { userAgent: BLOCKED_BOTS, disallow: "/" },
      {
        userAgent: "*",
        allow: ["/"],
        disallow: ["/analytics", "/api/", "/past/"],
        crawlDelay: 10
      }
    ],
    sitemap: `${baseUrl}/sitemap.xml`
  };
}
