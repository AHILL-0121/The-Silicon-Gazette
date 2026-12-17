import { NextResponse, type NextFetchEvent, type NextRequest } from "next/server";

import { recordLinkPreview } from "@/lib/analytics/previews";
import { previewBotPlatform } from "@/lib/analytics/sources";
import { toEditionDate } from "@/lib/date";
import { THEME_SCRIPT } from "@/lib/theme-script";

// ---------------------------------------------------------------------------
// Nonce-based Content-Security-Policy for the private /analytics dashboard.
//
// Next.js reads the nonce from the request's CSP header and adds it to its own
// scripts, which is why /analytics renders dynamically (app/analytics/layout).
// The root layout's inline theme script is static, so it is allowed by hash:
// reading the nonce there would force every public page to render dynamically.
// ---------------------------------------------------------------------------

let themeHash: Promise<string> | null = null;

function themeScriptHash(): Promise<string> {
    themeHash ??= crypto.subtle
        .digest("SHA-256", new TextEncoder().encode(THEME_SCRIPT))
        .then((digest) => `'sha256-${btoa(String.fromCharCode(...new Uint8Array(digest)))}'`);
    return themeHash;
}

// Paths only vulnerability scanners ask for. Answering 404 here, at the edge,
// skips rendering the app's not-found page for every probe.
const SCANNER_PATH =
    /^\/(wp-|wordpress|xmlrpc|phpmyadmin|pma|cgi-bin|vendor\/|\.git|\.env|\.aws|\.ssh|\.svn|\.ds_store|actuator|server-status|boaform|hudson|jenkins|solr|manager\/html)|\.(php\d?|asp|aspx|jsp|cgi|env|sql|bak|old|zip|tar|gz|rar|ini|ya?ml|log|git|swp)$/i;

const PAST_PAGE = /^\/gazette\/(\d{4}-\d{2}-\d{2})(\/story\/[^/]+)?\/?$/;

const EDGE_CACHE_404 = "public, s-maxage=86400, stale-while-revalidate=86400";

export async function middleware(request: NextRequest, event: NextFetchEvent) {
    const { pathname } = request.nextUrl;

    if (SCANNER_PATH.test(pathname)) {
        return new NextResponse("Not found", { status: 404, headers: { "Cache-Control": EDGE_CACHE_404 } });
    }

    if (request.method === "GET" || request.method === "HEAD") {
        // The home page only redirects to today's edition: do it here, not in a function.
        if (pathname === "/") {
            const response = NextResponse.redirect(new URL(`/gazette/${toEditionDate()}`, request.url), 307);
            response.headers.set("Cache-Control", "public, s-maxage=300");
            recordPreview(request, event);
            return response;
        }

        // /past/* is an internal twin of /gazette/*; never serve it under its own URL.
        if (pathname.startsWith("/past/")) {
            return NextResponse.redirect(new URL(pathname.replace(/^\/past\//, "/gazette/"), request.url), 308);
        }

        // Printed (past) editions never change: serve them from the cached twin.
        const past = PAST_PAGE.exec(pathname);
        if (past && past[1] < toEditionDate()) {
            recordPreview(request, event);
            return NextResponse.rewrite(new URL(pathname.replace(/^\/gazette\//, "/past/"), request.url));
        }
    }

    if (!pathname.startsWith("/analytics")) {
        recordPreview(request, event);
        return NextResponse.next();
    }

    const nonce = btoa(crypto.randomUUID());
    const dev = process.env.NODE_ENV === "development";

    const csp = [
        "default-src 'self'",
        // React's dev tooling needs eval; production never does.
        `script-src 'self' 'nonce-${nonce}' 'strict-dynamic' ${await themeScriptHash()}${dev ? " 'unsafe-eval'" : ""}`,
        // Inline style attributes (charts, animations) carry no script risk.
        "style-src 'self' 'unsafe-inline'",
        "img-src 'self' data: blob:",
        "font-src 'self' data:",
        "connect-src 'self'",
        "object-src 'none'",
        "base-uri 'self'",
        "form-action 'self'",
        "frame-ancestors 'none'",
        ...(dev ? [] : ["upgrade-insecure-requests"])
    ].join("; ");

    const requestHeaders = new Headers(request.headers);
    requestHeaders.set("x-nonce", nonce);
    requestHeaders.set("Content-Security-Policy", csp);

    const response = NextResponse.next({ request: { headers: requestHeaders } });
    response.headers.set("Content-Security-Policy", csp);
    return response;
}

/**
 * Public pages: counts link-preview fetches (lib/analytics/previews) after the
 * response, without touching it.
 */
function recordPreview(request: NextRequest, event: NextFetchEvent): void {
    if (request.method !== "GET") return;
    const platform = previewBotPlatform(request.headers.get("user-agent") ?? "");
    if (!platform) return;
    const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? request.headers.get("x-real-ip") ?? "unknown";
    event.waitUntil(recordLinkPreview(platform, request.nextUrl.pathname, ip));
}

export const config = {
    // Pages, plus any path that looks like a scanner probe (those have file
    // extensions). Skipped: API routes, social-card images and Next.js assets.
    matcher: ["/((?!api/|og/|_next/|favicon\\.ico|robots\\.txt|sitemap\\.xml|llms\\.txt|icon\\.png|apple-icon\\.png).*)"]
};
