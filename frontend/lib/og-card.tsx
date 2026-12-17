import { readFile } from "node:fs/promises";
import path from "node:path";

import { ImageResponse } from "next/og";

import { siteUrl } from "./site";

/**
 * The dynamic social card: a 1200×630 image drawn on the server for every
 * edition and story, from that day's stored headline. Layout, fonts and colours
 * mirror the site (blackletter nameplate, Caslon headline, cherry-red chip).
 *
 * Satori (behind next/og) only understands a subset of CSS: flexbox layout,
 * no pseudo-elements, no filters. Every element with more than one child is a
 * flex container for that reason.
 */

export const OG_WIDTH = 1200;
export const OG_HEIGHT = 630;

export type OgTheme = "dark" | "light";

export interface CardData {
  /** The chip: "Lead story" or the story's category. */
  chip: string;
  /** Muted text beside the chip (edition cards only). */
  kicker?: string;
  headline: string;
  /** "Monday, 30 November 2026". */
  dateline: string;
  issue: number;
  /** Left side of the footer strip: source, read time. */
  footer: string[];
}

const CHERRY = "#D2042D";

const PALETTE = {
  dark: {
    bg: "#0A0A0A",
    ink: "#EEEDED",
    soft: "#BDBABA",
    muted: "#8C8A8A",
    dot: "rgba(238,237,237,0.08)",
    glow: "rgba(210,4,45,0.30)",
    footBg: CHERRY,
    footInk: "#FFFFFF",
    footDim: "rgba(255,255,255,0.7)",
    footAccent: "#FFFFFF"
  },
  light: {
    bg: "#ECEBEB",
    ink: "#0A0A0A",
    soft: "#3D3B3B",
    muted: "#5F5D5D",
    dot: "rgba(10,10,10,0.11)",
    glow: "rgba(210,4,45,0.20)",
    footBg: "#0A0A0A",
    footInk: "#ECEBEB",
    footDim: "rgba(236,235,235,0.55)",
    footAccent: "#FF4D6A"
  }
} satisfies Record<OgTheme, Record<string, string>>;

export function parseTheme(value: string | null): OgTheme {
  return value === "light" ? "light" : "dark";
}

/** Larger type for short headlines, smaller for long ones; four lines at most. */
function headlineSize(text: string): number {
  const length = text.length;
  if (length <= 48) return 84;
  if (length <= 80) return 72;
  if (length <= 110) return 62;
  return 54;
}

const FONT_DIR = path.join(process.cwd(), "assets", "fonts");
const readFont = (file: string) => readFile(path.join(FONT_DIR, file));

let fontsPromise: ReturnType<typeof loadFonts> | null = null;

async function loadFonts() {
  const [nameplate, display, uiSemi, uiBold] = await Promise.all([
    readFont("UnifrakturCook-Bold.ttf"),
    readFont("LibreCaslonText-Bold.ttf"),
    readFont("LibreFranklin-SemiBold.ttf"),
    readFont("LibreFranklin-Bold.ttf")
  ]);
  return [
    { name: "Nameplate", data: nameplate, weight: 700 as const, style: "normal" as const },
    { name: "Display", data: display, weight: 700 as const, style: "normal" as const },
    { name: "UI", data: uiSemi, weight: 600 as const, style: "normal" as const },
    { name: "UI", data: uiBold, weight: 700 as const, style: "normal" as const }
  ];
}

function domain(): string {
  return siteUrl().replace(/^https?:\/\//, "");
}

function Card({ data, theme }: { data: CardData; theme: OgTheme }) {
  const c = PALETTE[theme];
  const size = headlineSize(data.headline);
  const rule = (
    <div style={{ display: "flex", flexDirection: "column", margin: "22px 64px 0", gap: 3 }}>
      <div style={{ height: 2, background: c.ink, opacity: 0.85 }} />
      <div style={{ height: 2, background: c.ink, opacity: 0.85 }} />
    </div>
  );

  return (
    <div
      style={{
        width: OG_WIDTH,
        height: OG_HEIGHT,
        display: "flex",
        flexDirection: "column",
        position: "relative",
        background: c.bg,
        color: c.ink,
        fontFamily: "UI"
      }}
    >
      {/* dot grid and corner glow */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          display: "flex",
          backgroundImage: `radial-gradient(circle, ${c.dot} 1.5px, transparent 1.5px)`,
          backgroundSize: "26px 26px"
        }}
      />
      <div
        style={{
          position: "absolute",
          right: -140,
          top: -200,
          width: 620,
          height: 620,
          display: "flex",
          backgroundImage: `radial-gradient(circle, ${c.glow} 0%, rgba(210,4,45,0) 65%)`
        }}
      />

      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "46px 64px 0" }}>
        <div style={{ display: "flex", fontFamily: "Nameplate", fontSize: 58, lineHeight: 1 }}>The Silicon Gazette</div>
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "flex-end",
            gap: 6,
            fontSize: 20,
            fontWeight: 600,
            letterSpacing: "0.1em",
            textTransform: "uppercase"
          }}
        >
          <div style={{ display: "flex", color: c.soft }}>{data.dateline}</div>
          <div style={{ display: "flex", color: c.muted }}>{`Vol. I · No. ${data.issue}`}</div>
        </div>
      </div>
      {rule}

      <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", flex: 1, padding: "0 64px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <div
            style={{
              display: "flex",
              background: CHERRY,
              color: "#FFFFFF",
              fontSize: 20,
              fontWeight: 700,
              letterSpacing: "0.1em",
              textTransform: "uppercase",
              padding: "11px 18px",
              borderRadius: 6
            }}
          >
            {data.chip}
          </div>
          {data.kicker && (
            <div
              style={{
                display: "flex",
                color: c.muted,
                fontSize: 20,
                fontWeight: 600,
                letterSpacing: "0.1em",
                textTransform: "uppercase"
              }}
            >
              {data.kicker}
            </div>
          )}
        </div>
        <div
          style={{
            display: "block",
            marginTop: 26,
            fontFamily: "Display",
            fontSize: size,
            lineHeight: 1.08,
            letterSpacing: "-0.02em",
            lineClamp: 4
          }}
        >
          {data.headline}
        </div>
      </div>

      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          height: 78,
          padding: "0 64px",
          background: c.footBg,
          color: c.footInk,
          fontSize: 22,
          fontWeight: 600
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
          {data.footer.map((part, index) => (
            <div key={index} style={{ display: "flex", alignItems: "center", gap: 18 }}>
              {index > 0 && <div style={{ display: "flex", width: 6, height: 6, borderRadius: 3, background: c.footDim }} />}
              <div style={{ display: "flex" }}>{part}</div>
            </div>
          ))}
        </div>
        <div style={{ display: "flex", fontWeight: 700, letterSpacing: "0.04em", color: c.footAccent }}>{domain()}</div>
      </div>
    </div>
  );
}

/** Cache lifetimes: past editions never change, today's can until it is printed. */
export const CARD_CACHE = {
  today: "public, max-age=300, s-maxage=3600, stale-while-revalidate=86400",
  past: "public, max-age=86400, s-maxage=31536000, stale-while-revalidate=604800"
};

export async function renderCard(data: CardData, theme: OgTheme, cacheControl: string): Promise<ImageResponse> {
  fontsPromise ??= loadFonts();
  const fonts = await fontsPromise;
  return new ImageResponse(<Card data={data} theme={theme} />, {
    width: OG_WIDTH,
    height: OG_HEIGHT,
    fonts,
    headers: { "Cache-Control": cacheControl }
  });
}

/** The site-wide card (app/og/route.tsx), used when an edition or story has no card to draw. */
export const FALLBACK_CARD_PATH = "/og";
