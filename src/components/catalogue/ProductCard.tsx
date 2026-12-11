"use client";

import { useState } from "react";
import Link from "@/components/ui/Link";
import { useT } from "@/i18n/client";
import { term } from "@/i18n/dictionaries";
import { cn } from "@/lib/cn";
import { SaveButton } from "@/components/catalogue/SaveButton";
import { toSavedProduct } from "@/lib/albums-store";
import { NO_PHOTO_IMAGE } from "@/lib/placeholder";
import { OptImage } from "@/components/ui/OptImage";

export type ProductCardData = {
  id: string;
  name: string;
  category: string;
  price: string;
  salePrice?: string | null;
  discount?: number | null;
  href: string;
  image?: string | null;
  /** Lifestyle photo shown over the card on hover (Figma card state with the photo background). */
  hoverImage?: string | null;
  /** force the filled heart (product is in the album being viewed) */
  saved?: boolean;
  /** number of variants (colours, finishes…) behind this card */
  options?: number;
  /** the price shown is the lowest of the variants */
  fromPrice?: boolean;
  /** available from stock (at least one variant) */
  inStock?: boolean;
  /** on display in the Simetria showroom */
  inShowroom?: boolean;
  /** manufacturing lead time of a made-to-order product, typed in the admin ("6–8 wks") */
  leadTime?: string | null;
};

type Props = {
  product: ProductCardData;
  className?: string;
  imageClassName?: string;
  /** Smaller card next to the open filter sidebar: 14px padding, 13px price, no discount badge. */
  compact?: boolean;
};

/** Figma "product card": light panel, name/category top-left, heart top-right, price bottom-left. */
export function ProductCard({ product, className, imageClassName, compact = false }: Props) {
  const t = useT();
  // the hover photo is only requested once the pointer is on the card (saves one download per card)
  const [hovered, setHovered] = useState(false);
  const onSale = Boolean(product.salePrice);
  const image = product.image ?? NO_PHOTO_IMAGE;
  // hover: the second photo fills the card; with a single photo that same photo is used; no photo: no hover photo
  const hoverImage = product.hoverImage ?? product.image ?? null;
  return (
    <div
      className={cn(
        "group relative flex flex-col justify-between overflow-hidden",
        compact ? "bg-[#eeedeb]/75 p-[14px]" : "bg-[#f2f2f2] p-4",
        className
      )}
      onPointerEnter={() => setHovered(true)}
    >
      <Link href={product.href} className="absolute inset-0" aria-label={product.name} />
      {image && (
        <div className="pointer-events-none absolute inset-0 m-auto h-[62%] w-[85%]">
          <OptImage src={image} alt="" sizes="(min-width: 1280px) 384px, (min-width: 640px) 33vw, 50vw" quality={75} lazy className={cn("object-contain", imageClassName)} />
        </div>
      )}
      {/* Hover: the second (lifestyle) photo fades in over the card and the copy turns white */}
      {hoverImage && (
        <span
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-500 ease-out group-hover:opacity-100"
        >
          {hovered && <OptImage src={hoverImage} alt="" sizes="(min-width: 1280px) 384px, (min-width: 640px) 33vw, 50vw" quality={75} className="object-cover" />}
          <span className="absolute inset-0 bg-black/20" />
        </span>
      )}
      <div className="pointer-events-none relative flex items-start justify-between">
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-[5px] leading-none">
            <p className={cn("text-[14px] tracking-[-0.04em] text-black transition-colors duration-300", hoverImage && "group-hover:text-white")}>{product.name}</p>
            <p className="text-[13px] tracking-[-0.04em] text-tertiary">{term(t, product.category)}</p>
            {product.options && product.options > 1 ? (
              <p className={cn("text-[13px] tracking-[-0.04em] text-tertiary transition-colors duration-300", hoverImage && "group-hover:text-white/80")}>{t.catalogue.options(product.options)}</p>
            ) : null}
          </div>
          {!compact && onSale && product.discount ? (
            <span className="w-fit border border-[#fb3b30] px-2 py-1 text-[14px] leading-[1.3] tracking-[-0.04em] text-[#fb3b30]">
              {t.catalogue.off(product.discount)}
            </span>
          ) : null}
        </div>
        <SaveButton productId={product.id} product={toSavedProduct(product)} saved={product.saved} className="pointer-events-auto" />
      </div>
      <div className="pointer-events-none relative flex items-center justify-between gap-3">
        <span className="flex items-center gap-1.5">
        {onSale ? (
          <>
            <span className={cn("text-[13px] font-light leading-none line-through transition-colors duration-300", compact ? "text-black" : "text-secondary", hoverImage && "group-hover:text-white/80")}>{product.price}</span>
            <span className={cn("text-[#fb3b30]", compact ? "text-[13px] font-light leading-none" : "text-[16px] leading-[1.3] tracking-[-0.04em]")}>
              {product.salePrice}
            </span>
          </>
        ) : (
          <span className={cn("text-black transition-colors duration-300", compact ? "text-[13px] font-light leading-none" : "text-[16px] leading-[1.3] tracking-[-0.04em]", hoverImage && "group-hover:text-white")}>
            {!product.price ? t.product.onRequest : product.fromPrice ? `${t.product.from} ${product.price}` : product.price}
          </span>
        )}
        </span>
        {/* Figma availability (4578:36404): 8px dot + semibold 13px — in the showroom, from stock, or made to order */}
        <span className={cn("flex items-center gap-1.5 text-[13px] font-semibold leading-[1.2] tracking-[-0.04em] transition-colors duration-300", hoverImage && "group-hover:text-white")}>
            {product.inShowroom ? (
              <>
                <span className="size-2 shrink-0 rounded-full bg-[#389454]" aria-hidden />
                <span className={cn("text-[#262626]", hoverImage && "group-hover:text-white")}>{t.catalogue.inShowroom}</span>
              </>
            ) : product.inStock ? (
              <>
                <span className="size-2 shrink-0 rounded-full bg-brand" aria-hidden />
                <span className={cn("text-[#262626]", hoverImage && "group-hover:text-white")}>{t.catalogue.inStock}</span>
              </>
            ) : (
              <>
                <span className="size-2 shrink-0 rounded-full border border-[#6e6e6e]" aria-hidden />
                <span className={cn("text-[#6e6e6e]", hoverImage && "group-hover:text-white/80")}>
                  {product.leadTime ? `${t.catalogue.madeToOrder}: ${product.leadTime}` : t.catalogue.madeToOrder}
                </span>
              </>
            )}
          </span>
      </div>
    </div>
  );
}
