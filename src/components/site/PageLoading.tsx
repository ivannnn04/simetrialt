import { SiteHeader } from "@/components/site/Header";

/**
 * Shown at once while a catalogue or product page is prepared on the server, so a click answers immediately
 * instead of leaving the previous page on screen.
 */
export function PageLoading({ variant }: { variant: "grid" | "product" }) {
  const block = "animate-pulse rounded-sm bg-black/[0.06]";
  return (
    <div className="flex w-full flex-col bg-cream pb-10 md:pb-[120px]" aria-busy="true">
      <SiteHeader variant="solid" />
      <div className="fixed left-0 top-0 z-50 h-0.5 w-full overflow-hidden">
        <div className="h-full w-1/3 animate-[loading-bar_1.1s_ease-in-out_infinite] bg-black/70" />
      </div>
      <div className="mx-auto flex w-full max-w-[1440px] flex-col gap-[35px] px-4 py-[50px] md:px-10">
        <div className={`${block} h-4 w-48`} />
        {variant === "grid" ? (
          <>
            <div className={`${block} h-16 w-2/3 md:h-24`} />
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              {Array.from({ length: 6 }, (_, i) => (
                <div key={i} className={`${block} aspect-[4/3.6]`} />
              ))}
            </div>
          </>
        ) : (
          <div className="grid grid-cols-1 gap-10 md:grid-cols-2">
            <div className={`${block} aspect-[4/3]`} />
            <div className="flex flex-col gap-4">
              <div className={`${block} h-4 w-24`} />
              <div className={`${block} h-10 w-3/4`} />
              <div className={`${block} h-6 w-32`} />
              <div className={`${block} h-24 w-full`} />
              <div className={`${block} h-10 w-full`} />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
