import Image from "next/image";

/** Photos hosted on Vercel Blob go through the Next.js image optimizer (WebP, right size); anything else (SVG, data URI, external) is served as is. */
export function isOptimizable(src: string): boolean {
  try {
    return new URL(src).hostname.endsWith(".blob.vercel-storage.com");
  } catch {
    return false;
  }
}

type Props = {
  src: string;
  alt: string;
  /** what the browser should assume about the rendered width, e.g. "(min-width: 993px) 50vw, 100vw" */
  sizes: string;
  className?: string;
  priority?: boolean;
  lazy?: boolean;
  quality?: 75 | 85;
  draggable?: boolean;
};

/** `next/image` in `fill` mode: the parent must be `relative` (or absolutely positioned) and have a size. */
export function OptImage({ src, alt, sizes, className, priority, lazy, quality = 85, draggable = false }: Props) {
  return (
    <Image
      src={src}
      alt={alt}
      fill
      sizes={sizes}
      quality={quality}
      priority={priority}
      loading={priority ? undefined : lazy ? "lazy" : undefined}
      unoptimized={!isOptimizable(src)}
      draggable={draggable}
      className={className}
    />
  );
}
