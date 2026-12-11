"use client";

import { LOGO_PATHS, LOGO_VIEWBOX } from "@/data/logo-paths";
import { cn } from "@/lib/cn";

/** Footer wordmark (Figma footer): scales to the full container width; clicking it takes the visitor back to the top. */
export function FooterLogo({ className }: { className?: string }) {
  return (
    <button
      type="button"
      aria-label="Simetria"
      onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
      className="block w-full cursor-pointer text-warm transition-colors duration-500 ease-out hover:text-[#ddd3c5]"
    >
      <svg
        viewBox={`0 0 ${LOGO_VIEWBOX.width} ${LOGO_VIEWBOX.height}`}
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={cn("block h-auto w-full", className)}
        aria-hidden
      >
        {LOGO_PATHS.map((d, i) => (
          <path key={i} d={d} fill="currentColor" />
        ))}
      </svg>
    </button>
  );
}
