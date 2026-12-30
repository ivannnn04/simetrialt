"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/cn";
import { OptImage } from "@/components/ui/OptImage";

type Props = { images: (string | null | undefined)[]; name: string };

/**
 * Product photos: a vertical stack next to the info column on desktop (Figma node 4217:46872);
 * up to 992px a horizontal snap slider with dots, and the info column follows below.
 * Clicking a photo opens it full screen in a lightbox with arrows and a strip of thumbnails.
 */
export function ProductGallery({ images, name }: Props) {
  const track = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const [open, setOpen] = useState<number | null>(null);
  const photos = images.filter((src): src is string => Boolean(src));

  const onScroll = () => {
    const el = track.current;
    if (!el) return;
    const i = Math.round(el.scrollLeft / el.clientWidth);
    if (i !== active) setActive(i);
  };

  const goTo = (i: number) => track.current?.scrollTo({ left: i * track.current.clientWidth, behavior: "smooth" });

  return (
    <div className="flex flex-col gap-4">
      <div
        ref={track}
        onScroll={onScroll}
        className="flex snap-x snap-mandatory gap-4 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden min-[993px]:snap-none min-[993px]:flex-col min-[993px]:overflow-visible"
      >
        {images.map((src, i) => (
          <figure
            key={i}
            className="relative flex aspect-[640/452] w-full shrink-0 snap-start items-center justify-center overflow-hidden bg-[#f2f2f2]"
          >
            {src ? (
              <button
                type="button"
                onClick={() => setOpen(Math.max(0, photos.indexOf(src)))}
                className="relative size-full cursor-zoom-in"
                aria-label={`Open photo ${i + 1} full screen`}
              >
                <OptImage src={src} alt={i === 0 ? name : ""} sizes="(min-width: 993px) 50vw, 100vw" priority={i === 0} lazy={i > 1} className="object-cover" />
              </button>
            ) : null}
          </figure>
        ))}
      </div>
      {images.length > 1 && (
        <div className="flex items-center justify-center gap-2 min-[993px]:hidden" role="tablist" aria-label="Photos">
          {images.map((_, i) => (
            <button
              key={i}
              type="button"
              role="tab"
              aria-selected={i === active}
              aria-label={`Photo ${i + 1}`}
              onClick={() => goTo(i)}
              className={cn("size-2 rounded-full transition-colors", i === active ? "bg-dark" : "bg-line hover:bg-tertiary")}
            />
          ))}
        </div>
      )}
      {open !== null && photos.length > 0 && (
        <Lightbox photos={photos} name={name} start={open} onClose={() => setOpen(null)} />
      )}
    </div>
  );
}

function Lightbox({ photos, name, start, onClose }: { photos: string[]; name: string; start: number; onClose: () => void }) {
  const [index, setIndex] = useState(start);
  const strip = useRef<HTMLDivElement>(null);
  const touchX = useRef<number | null>(null);
  const count = photos.length;
  const go = useCallback((i: number) => setIndex(((i % count) + count) % count), [count]);

  // keyboard: arrows to browse, Esc to close; the page behind doesn't scroll while open
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowRight") setIndex((i) => (i + 1) % count);
      else if (e.key === "ArrowLeft") setIndex((i) => (i - 1 + count) % count);
    };
    window.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
    };
  }, [count, onClose]);

  // the photo's own size: a small manufacturer photo (some are ~400 px) is shown at most twice its size instead of being
  // blown up to the whole screen and turning blurry
  const [natural, setNatural] = useState<Record<string, { w: number; h: number }>>({});
  const src = photos[index];
  useEffect(() => {
    if (natural[src]) return;
    const img = new window.Image();
    img.onload = () => setNatural((n) => ({ ...n, [src]: { w: img.naturalWidth, h: img.naturalHeight } }));
    img.src = src;
  }, [src, natural]);
  const size = natural[src];

  // keep the active thumbnail in view
  useEffect(() => {
    const thumb = strip.current?.children[index] as HTMLElement | undefined;
    thumb?.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
  }, [index]);

  const arrow = "absolute top-1/2 z-10 flex size-12 -translate-y-1/2 items-center justify-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/25";

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={name}
      className="fixed inset-0 z-[1000] flex flex-col bg-[#111110] text-white"
    >
      <div className="flex items-center justify-between px-4 py-3 text-[14px] tracking-[-0.02em] md:px-8">
        <span className="opacity-70">
          {index + 1} / {count}
        </span>
        <button type="button" onClick={onClose} aria-label="Close" className="flex size-10 items-center justify-center rounded-full text-[28px] leading-none hover:bg-white/15">
          ×
        </button>
      </div>

      <div
        className="relative flex min-h-0 flex-1 items-center justify-center px-4 md:px-20"
        onClick={(e) => e.target === e.currentTarget && onClose()}
        onTouchStart={(e) => (touchX.current = e.touches[0].clientX)}
        onTouchEnd={(e) => {
          if (touchX.current === null) return;
          const dx = e.changedTouches[0].clientX - touchX.current;
          if (Math.abs(dx) > 40) go(index + (dx < 0 ? 1 : -1));
          touchX.current = null;
        }}
      >
        <div className="relative size-full" style={size ? { maxWidth: size.w * 2, maxHeight: size.h * 2 } : undefined}>
          <OptImage key={src} src={src} alt={name} sizes="100vw" className="select-none object-contain" />
        </div>
        {count > 1 && (
          <>
            <button type="button" onClick={() => go(index - 1)} aria-label="Previous photo" className={cn(arrow, "left-2 md:left-6")}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M15 18l-6-6 6-6" /></svg>
            </button>
            <button type="button" onClick={() => go(index + 1)} aria-label="Next photo" className={cn(arrow, "right-2 md:right-6")}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M9 6l6 6-6 6" /></svg>
            </button>
          </>
        )}
      </div>

      {count > 1 && (
        <div ref={strip} className="flex shrink-0 gap-2 overflow-x-auto px-4 py-4 [scrollbar-width:thin] md:justify-center-safe md:px-8">
          {photos.map((src, i) => (
            <button
              key={src + i}
              type="button"
              onClick={() => setIndex(i)}
              aria-label={`Photo ${i + 1}`}
              aria-current={i === index}
              className={cn(
                // relative: the thumbnail is a fill image and must stay inside its button, not cover the whole lightbox
                "relative h-16 w-20 shrink-0 overflow-hidden border-2 transition-opacity md:h-20 md:w-24",
                i === index ? "border-white opacity-100" : "border-transparent opacity-50 hover:opacity-90"
              )}
            >
              <OptImage src={src} alt="" sizes="96px" quality={75} lazy className="object-cover" />
            </button>
          ))}
        </div>
      )}
    </div>,
    document.body
  );
}
