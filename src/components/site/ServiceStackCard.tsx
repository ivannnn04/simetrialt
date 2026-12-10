"use client";

import type { CSSProperties, ReactNode } from "react";

/**
 * A pinned card of the home "services" stack. Cards that are covered by the next one only show
 * their header strip; clicking anywhere on the card (except its own links/buttons) scrolls the
 * page to the position where this card is the top one and fully open.
 */
export function ServiceStackCard({ className, style, children }: { className?: string; style?: CSSProperties; children: ReactNode }) {
  const open = (e: React.MouseEvent<HTMLElement> | React.KeyboardEvent<HTMLElement>) => {
    if ((e.target as HTMLElement).closest("a, button")) return;
    const card = e.currentTarget;
    const parent = card.parentElement;
    if (!parent) return;
    let flowTop = parent.getBoundingClientRect().top + window.scrollY;
    for (const sib of Array.from(parent.children)) {
      if (sib === card) break;
      flowTop += (sib as HTMLElement).offsetHeight;
    }
    const pin = parseFloat(getComputedStyle(card).top) || 0;
    window.scrollTo({ top: Math.max(0, flowTop - pin), behavior: "smooth" });
  };
  return (
    <article
      className={className}
      style={style}
      onClick={open}
      onKeyDown={(e) => {
        if (e.key === "Enter" && e.target === e.currentTarget) open(e);
      }}
      tabIndex={0}
    >
      {children}
    </article>
  );
}
