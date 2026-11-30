import type { Config } from "tailwindcss";

const token = (name: string) => `rgb(var(--${name}) / <alpha-value>)`;

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./lib/**/*.{ts,tsx}"],
  darkMode: ["selector", '[data-theme="dark"]'],
  theme: {
    extend: {
      colors: {
        paper: token("paper"),
        surface: token("surface"),
        ink: token("ink"),
        "ink-soft": token("ink-soft"),
        muted: token("muted"),
        rule: token("rule"),
        signal: token("signal"),
        "signal-text": token("signal-text"),
        "signal-ink": token("signal-ink"),
        ok: token("ok"),
        "ok-text": token("ok-text"),
        watch: token("watch"),
        "watch-text": token("watch-text"),
        warn: token("warn"),
        "warn-text": token("warn-text")
      },
      fontFamily: {
        nameplate: ["var(--font-nameplate)", "\"Old English Text MT\"", "serif"],
        display: ["var(--font-display)", "Georgia", "serif"],
        serif: ["var(--font-serif)", "Georgia", "serif"],
        sans: ["var(--font-sans)", "system-ui", "sans-serif"],
        mono: ["var(--font-mono)", "ui-monospace", "monospace"]
      },
      maxWidth: {
        page: "82rem",
        measure: "42rem"
      },
      letterSpacing: {
        label: "0.08em"
      },
      keyframes: {
        marquee: {
          from: { transform: "translateX(0)" },
          to: { transform: "translateX(-50%)" }
        },
        "fade-up": {
          from: { opacity: "0", transform: "translateY(8px)" },
          to: { opacity: "1", transform: "translateY(0)" }
        },
        pulse: {
          "0%, 100%": { opacity: "1" },
          "50%": { opacity: "0.35" }
        }
      },
      animation: {
        "fade-up": "fade-up 0.35s ease-out both",
        blink: "pulse 1.6s ease-in-out infinite"
      }
    }
  },
  plugins: []
};

export default config;
