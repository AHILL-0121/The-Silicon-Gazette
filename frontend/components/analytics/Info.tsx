"use client";

import { useId } from "react";

import { glossaryFor, type GlossaryEntry } from "./glossary";

/**
 * A small "i" that opens a card on hover or keyboard focus explaining a metric.
 * Pass a glossary `term` (a title or panel id), or an `entry` to write one inline.
 * The card is a tooltip: it describes the button and never takes focus.
 */
export function Info({ term, entry, align = "left" }: { term?: string; entry?: GlossaryEntry; align?: "left" | "right" | "center" }) {
    const id = useId();
    const data = entry ?? glossaryFor(term);
    if (!data) return null;
    const position = align === "right" ? "right-0" : align === "center" ? "left-1/2 -translate-x-1/2" : "left-0";
    return (
        <span className="group/info relative inline-flex align-middle">
            <button
                type="button"
                aria-label={`About ${data.title}`}
                aria-describedby={id}
                className="inline-flex h-4 w-4 items-center justify-center rounded-full border border-rule font-sans text-[0.625rem] font-bold leading-none text-muted transition-colors hover:border-ink hover:text-ink focus-visible:border-ink focus-visible:text-ink"
            >
                i
            </button>
            <span
                id={id}
                role="tooltip"
                className={`pointer-events-none absolute top-full z-[70] mt-2 hidden w-72 max-w-[calc(100vw-2rem)] rounded-xl border border-rule bg-surface p-3.5 text-left opacity-0 shadow-xl transition-opacity duration-150 group-hover/info:block group-hover/info:opacity-100 group-focus-within/info:block group-focus-within/info:opacity-100 max-sm:fixed max-sm:inset-x-4 max-sm:w-auto max-sm:max-w-none max-sm:translate-x-0 ${position}`}
            >
                <span className="block font-display text-base leading-tight text-ink">{data.title}</span>
                <span className="mt-1.5 block text-xs leading-relaxed text-ink-soft">{data.what}</span>
                {data.how && (
                    <span className="mt-2 block text-xs leading-relaxed text-muted">
                        <b className="font-semibold text-ink-soft">How it&apos;s counted. </b>
                        {data.how}
                    </span>
                )}
                {data.good && (
                    <span className="mt-2 block border-t border-rule pt-2 text-xs leading-relaxed text-muted">
                        <b className="font-semibold text-ink-soft">Reading it. </b>
                        {data.good}
                    </span>
                )}
            </span>
        </span>
    );
}
