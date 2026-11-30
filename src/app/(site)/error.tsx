"use client";

import { startTransition, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useT } from "@/i18n/client";

/** A page of the site failed to load (e.g. the database did not answer): offer to try again. */
export default function SiteError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const t = useT();
  const router = useRouter();
  useEffect(() => console.error(error), [error]);
  return (
    <div className="mx-auto flex w-full max-w-[1400px] flex-1 flex-col items-start gap-6 px-4 py-32 md:px-[132px]">
      <p className="text-[20px] tracking-[-0.04em] text-ink">{t.catalogue.loadError}</p>
      <button
        type="button"
        onClick={() => startTransition(() => (router.refresh(), reset()))}
        className="bg-dark px-8 py-[11px] text-[13px] font-medium text-white transition-colors hover:bg-accent"
      >
        {t.catalogue.retry}
      </button>
    </div>
  );
}
