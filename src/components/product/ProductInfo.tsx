"use client";

import { useEffect, useRef, useState } from "react";
import Link from "@/components/ui/Link";
import { cn } from "@/lib/cn";
import { useLocale, useT } from "@/i18n/client";
import { AccessoryList, GroupedSelect, SplitSelect, controlHelp, factorValues, kelvinColour, pickVariant, splitAccessories } from "@/components/product/preview";
import { term } from "@/i18n/dictionaries";
import { SaveButton } from "@/components/catalogue/SaveButton";
import type { ProductVariant, ProductView } from "@/lib/product-page";
import type { SwatchGroup } from "@/lib/swatches";

function MinusIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={cn("size-6", className)} aria-hidden>
      <path d="M6 12h12" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" />
    </svg>
  );
}

function PlusIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={cn("size-6", className)} aria-hidden>
      <path d="M6 12h12M12 6v12" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" />
    </svg>
  );
}

/**
 * Product description folded to a few lines with an underlined "Read more", so the options,
 * quantity and buttons stay on the first screen. The toggle only appears when the text is longer.
 */
function Description({ text, more, less }: { text: string; more: string; less: string }) {
  const [open, setOpen] = useState(false);
  const [long, setLong] = useState(false);
  const ref = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (el) setLong(el.scrollHeight > el.clientHeight + 2);
  }, [text]);
  if (!text) return null;
  return (
    <div className="flex max-w-[448px] flex-col items-start gap-2">
      <p
        ref={ref}
        className={cn("whitespace-pre-line text-[16px] leading-[1.3] tracking-[-0.04em] text-[#2b2b2b]", !open && "line-clamp-4")}
      >
        {text}
      </p>
      {(long || open) && (
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          className="text-[14px] leading-[1.3] tracking-[-0.04em] text-black underline underline-offset-4 transition-colors hover:text-secondary"
        >
          {open ? less : more}
        </button>
      )}
    </div>
  );
}

/** Colour / material card: round swatches with name and code, or plain chips for text-only options. */
function SwatchList({ groups }: { groups: SwatchGroup[] }) {
  return (
    <div className="flex flex-col gap-5 pb-5 pt-1">
      {groups.map((g) => (
        <div key={g.title} className="flex flex-col gap-2">
          <p className="text-[12px] font-medium uppercase tracking-[0.02em] text-[#2b2b2b]">{g.title}</p>
          {g.note && <p className="text-[12px] leading-[1.35] tracking-[-0.02em] text-secondary">{g.note}</p>}
          <div className="flex flex-wrap gap-x-3 gap-y-3">
            {g.items.map((i, n) =>
              i.image ? (
                <figure key={n} className="flex w-[64px] flex-col items-center gap-1 text-center" title={[i.code, i.label, i.note].filter(Boolean).join(" · ")}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={i.image} alt={i.label} loading="lazy" className="size-11 rounded-full border border-[#e2e2e2] object-cover" />
                  <figcaption className="text-[11px] leading-[1.2] tracking-[-0.02em] text-[#2b2b2b]">
                    {i.label}
                    {i.code && <span className="block text-secondary">{i.code}</span>}
                  </figcaption>
                </figure>
              ) : (
                <span key={n} className="border border-[#e2e2e2] px-2 py-1 text-[12px] leading-[1.2] tracking-[-0.02em] text-[#2b2b2b]">
                  {i.label}
                  {i.code && <span className="text-secondary"> · {i.code}</span>}
                </span>
              )
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

type Props = {
  product: ProductView;
  /** the variant currently shown (photos, price, SKU, details follow it) */
  variant: ProductVariant;
  onSelect: (axis: string, value: string) => void;
  /** ?preview=1 — the option layout under review */
  preview?: boolean;
};

/** Right column of the Figma "Product page" (node 4217:46881): title, price, options, quantity, actions, details. */
export function ProductInfo({ product, variant, onSelect, preview = false }: Props) {
  const t = useT();
  const lt = useLocale() === "lt";
  // preview: accessories listed in the description become checkboxes sent with the inquiry
  const acc = preview ? splitAccessories(variant.description) : { text: variant.description, items: [] };
  const [extras, setExtras] = useState<string[]>([]);
  const toggleExtra = (name: string) => setExtras((x) => (x.includes(name) ? x.filter((n) => n !== name) : [...x, name]));
  const p = t.product;
  const [qty, setQty] = useState(1);
  const [openDetail, setOpenDetail] = useState<number | null>(0);
  const [added, setAdded] = useState(false);

  const price = variant.price;
  /** values of a selector row that exist together with the choices made in the rows above it */
  const valuesFor = (index: number) => {
    const above = product.axes.slice(0, index).map((a) => a.key);
    const fits = product.variants.filter((v) => above.every((k) => v.attrs[k] === variant.attrs[k]));
    const have = new Set(fits.map((v) => v.attrs[product.axes[index].key]));
    return product.axes[index].values.filter((value) => have.has(value));
  };
  const rowValues = (index: number) => (valuesFor(index).length ? valuesFor(index) : product.axes[index].values);
  /** preview: article-code options that all cost the same are not a real choice */
  const sameOptionPrice = (index: number) =>
    new Set(valuesFor(index).map((v) => pickVariant(product, variant, product.axes[index].key, v)?.priceCents)).size <= 1;
  // colour / material choices this variant offers (frame colour only on powder-coated frames, leather only in category F…)
  const choices = (product.choices ?? []).filter((g) => !g.skus || (variant.sku != null && g.skus.includes(variant.sku)));
  const [picked, setPicked] = useState<Record<string, string>>({});
  const pickedLine = choices
    .map((g) => {
      const item = g.items.find((i) => i.label === picked[g.title]);
      return `${g.title}: ${item ? [item.label, item.code].filter(Boolean).join(" ") : p.notChosen}`;
    })
    .join("; ");
  const inquiry = [
    `${product.name}${variant.label && product.variants.length > 1 ? ` – ${variant.label}` : ""}${variant.sku ? ` (${variant.sku})` : ""}`,
    pickedLine,
    extras.length ? `${p.accessoriesLine}: ${extras.join("; ")}` : "",
  ]
    .filter(Boolean)
    .join(" · ");
  // the variant's own details (dimensions, materials…) plus the brand's colour / material card
  const swatchRows = product.details.filter((d) => d.swatches?.length);
  const details = [...(variant.details.length ? variant.details : product.details.filter((d) => !d.swatches)), ...swatchRows];
  /** photo swatches only make sense when the variants actually have different photos */
  const distinctPhotos = new Set(product.variants.map((v) => v.image ?? "")).size > 1;
  /** a swatch shows the photo of the variant that has this value (keeping the other choices where possible) */
  const swatchFor = (axis: string, value: string) => {
    const wanted = { ...variant.attrs, [axis]: value };
    const exact = product.variants.find((v) => Object.entries(wanted).every(([k, val]) => v.attrs[k] === val));
    return (exact ?? product.variants.find((v) => v.attrs[axis] === value))?.image ?? null;
  };

  return (
    <div className="flex w-full flex-col gap-11 py-10">
      {preview && (
        <p className="self-start bg-[#fff1c2] px-3 py-1 text-[12px] font-medium tracking-[-0.02em] text-[#5c4a00]">{p.previewBadge}</p>
      )}
      <div className="flex w-full flex-col gap-9">
        <div className="flex w-full flex-col gap-8">
          <div className="flex w-full flex-col gap-8">
            <div className="flex w-full flex-col gap-4">
              <div className="flex w-full flex-col gap-1">
                <p className="text-[16px] leading-[1.3] tracking-[-0.04em] text-[#2b2b2b]">{product.brand}</p>
                <div className="flex w-full items-center justify-between gap-4">
                  <h1 className="text-[36px] leading-none tracking-[-0.04em] text-black">{product.name}</h1>
                  <SaveButton
                    productId={variant.id}
                    product={{
                      id: variant.id,
                      name: `${product.name}${variant.label && product.variants.length > 1 ? ` – ${variant.label}` : ""}`,
                      category: product.typology ?? product.category?.name ?? "",
                      brand: product.brand,
                      price: variant.price,
                      salePrice: null,
                      priceCents: variant.priceCents,
                      image: variant.image ?? null,
                      href: `/catalogue/${variant.slug}`,
                    }}
                    className="shrink-0 [&>button]:size-7 [&_svg]:size-7 md:[&>button]:size-9 md:[&_svg]:size-9"
                  />
                </div>
              </div>
              <p className="flex items-baseline gap-3 text-[24px] leading-[1.3] tracking-[-0.04em] text-black">
                {price}
                {variant.oldPrice && <span className="text-[16px] text-secondary line-through">{variant.oldPrice}</span>}
              </p>
              {variant.sku && <p className="text-[13px] leading-[1.3] tracking-[-0.04em] text-secondary">SKU {variant.sku}</p>}
              {variant.inStock && (
                <p className="flex items-center gap-2 text-[14px] leading-[1.3] tracking-[-0.04em] text-black">
                  <span className="size-2 rounded-full bg-brand" aria-hidden />
                  {t.product.inStock}
                  {variant.stockQty ? <span className="text-secondary">· {t.product.stockQty(variant.stockQty)}</span> : null}
                </p>
              )}
            </div>
            <Description key={variant.id} text={acc.text} more={p.readMore} less={p.readLess} />
          </div>

          {product.axes.length > 0 && (
            <div className="flex w-full max-w-[448px] flex-col gap-7">
              {product.axes.map((axis, index) =>
                // a selector this variant has no value for, with nothing to pick under the choices above (Atomo h 50 has no
                // base options): hidden instead of showing "—" and every value of the card
                // …or only the "Standard" stand-in for variants without this option
                (!variant.attrs[axis.key] && !valuesFor(index).length) ||
                (axis.standard != null && valuesFor(index).every((v) => axis.values.indexOf(v) === axis.standard)) ||
                // preview: technical article codes are not a choice (every variant stays reachable in the variants table)
                (preview && axis.key === "Option" && sameOptionPrice(index)) ? null : (
                <div key={axis.key} className="flex flex-col gap-3">
                  <p className="text-[16px] uppercase leading-[1.3] tracking-[-0.04em] text-[#2b2b2b]">
                    {term(t, axis.key)}: <span className="normal-case">{variant.attrs[axis.key] ?? "—"}</span>
                  </p>
                  {preview && rowValues(index).length > 12 && factorValues(rowValues(index)) ? (
                    // long combined names split into element / version / size / style rows
                    <SplitSelect
                      values={rowValues(index)}
                      current={variant.attrs[axis.key]}
                      onChange={(v) => onSelect(axis.key, v)}
                      labels={
                        rowValues(index).every((v) => v.includes(" – "))
                          ? [term(t, "Type"), term(t, "Version"), term(t, "Seats"), term(t, "Article")]
                          : [term(t, axis.key), term(t, "Version"), term(t, "Size"), term(t, "Style")]
                      }
                      standard={term(t, "Standard")}
                    />
                  ) : preview && (valuesFor(index).length || axis.values.length) > 12 ? (
                    <GroupedSelect
                      values={valuesFor(index).length ? valuesFor(index) : axis.values}
                      current={variant.attrs[axis.key]}
                      onChange={(v) => onSelect(axis.key, v)}
                      suffix={() => ""}
                    />
                  ) : (
                  <div className="flex flex-wrap items-center gap-2">
                    {(valuesFor(index).length ? valuesFor(index) : axis.values).map((value) => {
                      const active = variant.attrs[axis.key] === value;
                      const dot = axis.colours?.[axis.values.indexOf(value)] ?? (preview ? kelvinColour(value) : null);
                      const long = preview && value.length > 48;
                      const swatch = axis.key === "Colour" && distinctPhotos ? swatchFor(axis.key, value) : null;
                      return swatch ? (
                        <button
                          key={value}
                          type="button"
                          title={value}
                          aria-label={value}
                          aria-pressed={active}
                          onClick={() => onSelect(axis.key, value)}
                          className={cn(
                            "flex h-[81px] w-[61px] items-center justify-center bg-[#f2f2f2] p-2 transition-[border-color,filter] duration-300",
                            "border-b-2",
                            active ? "border-brand" : "border-transparent hover:border-line"
                          )}
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={swatch} alt="" className="size-full object-contain" />
                        </button>
                      ) : (
                        <button
                          key={value}
                          type="button"
                          aria-pressed={active}
                          title={long || (preview && axis.key === "Option") ? value : undefined}
                          onClick={() => onSelect(axis.key, value)}
                          className={cn(
                            "flex items-center justify-center gap-2 border p-[10px] text-[14px] leading-none tracking-[-0.04em] transition-colors duration-300",
                            active ? "border-[#1f1f1f] bg-[#1f1f1f] text-white" : "border-[#e2e2e2] text-black hover:border-dark"
                          )}
                        >
                          {dot && (
                            <span
                              aria-hidden
                              className={cn("size-5 shrink-0 rounded-full border", active ? "border-white/70" : "border-[#d6d6d6]")}
                              style={{ background: dot }}
                            />
                          )}
                          {preview && axis.key === "Option"
                            ? `${p.variantN} ${(valuesFor(index).length ? valuesFor(index) : axis.values).indexOf(value) + 1}`
                            : long ? `${value.slice(0, 46).replace(/[\s,–-]+\S*$/, "")}…` : value}
                        </button>
                      );
                    })}
                  </div>
                  )}
                  {preview && /control|dimming/i.test(axis.key) && variant.attrs[axis.key] && controlHelp(variant.attrs[axis.key], lt) && (
                    <p className="text-[12px] leading-[1.35] tracking-[-0.02em] text-secondary">{controlHelp(variant.attrs[axis.key], lt)}</p>
                  )}
                </div>
              ))}
            </div>
          )}

          {choices.length > 0 && (
            <div className="flex w-full max-w-[448px] flex-col gap-7">
              {choices.map((g) => {
                const current = g.items.find((i) => i.label === picked[g.title]);
                const set = (label: string) => setPicked((x) => ({ ...x, [g.title]: label }));
                const withImages = g.items.some((i) => i.image);
                return (
                  <div key={g.title} className="flex flex-col gap-3">
                    <p className="text-[16px] uppercase leading-[1.3] tracking-[-0.04em] text-[#2b2b2b]">
                      {term(t, g.title)}:{" "}
                      <span className="normal-case">{current ? [current.label, current.code].filter(Boolean).join(" · ") : p.notChosen}</span>
                    </p>
                    {withImages ? (
                      <div className="flex flex-wrap items-center gap-2">
                        {g.items.map((i) => {
                          const active = current?.label === i.label;
                          const name = [i.label, i.code, i.note].filter(Boolean).join(" · ");
                          return (
                            <button
                              key={i.label}
                              type="button"
                              title={name}
                              aria-label={name}
                              aria-pressed={active}
                              onClick={() => set(i.label)}
                              className={cn(
                                "flex size-10 items-center justify-center rounded-full border-2 p-[2px] transition-colors duration-300",
                                active ? "border-[#1f1f1f]" : "border-transparent hover:border-line"
                              )}
                            >
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img src={i.image} alt="" className="size-full rounded-full border border-[#e2e2e2] object-cover" />
                            </button>
                          );
                        })}
                      </div>
                    ) : g.items.length === 1 ? (
                      <p className="text-[14px] leading-[1.3] tracking-[-0.04em] text-[#2b2b2b]">{g.items[0].label}</p>
                    ) : (
                      <select
                        value={current?.label ?? ""}
                        onChange={(e) => set(e.target.value)}
                        className="h-[39px] w-full border border-[#e2e2e2] bg-transparent px-3 text-[14px] tracking-[-0.04em] text-black focus:border-dark focus:outline-none"
                      >
                        <option value="">{p.choose}</option>
                        {g.items.map((i) => (
                          <option key={i.label} value={i.label}>
                            {i.label}
                          </option>
                        ))}
                      </select>
                    )}
                    {g.note && <p className="text-[12px] leading-[1.35] tracking-[-0.02em] text-secondary">{g.note}</p>}
                  </div>
                );
              })}
              <p className="text-[12px] leading-[1.35] tracking-[-0.02em] text-secondary">{p.chooseHint}</p>
            </div>
          )}

          {preview && <AccessoryList items={acc.items} picked={extras} onToggle={toggleExtra} title={p.accessories} hint={p.accessoriesHint} />}


          <div className="flex h-[45px] items-center gap-2">
            <button
              type="button"
              aria-label={p.decrease}
              onClick={() => setQty((q) => Math.max(1, q - 1))}
              className="flex size-6 items-center justify-center text-ink transition-colors hover:text-accent"
            >
              <MinusIcon />
            </button>
            <p className="w-[31px] p-[10px] text-center text-[18px] leading-[1.3] tracking-[-0.04em] text-[#1b2a41]" aria-live="polite">
              {qty}
            </p>
            <button
              type="button"
              aria-label={p.increase}
              onClick={() => setQty((q) => q + 1)}
              className="flex size-6 items-center justify-center text-ink transition-colors hover:text-accent"
            >
              <PlusIcon />
            </button>
          </div>
        </div>

        <div className="flex w-full items-center gap-3">
          <button
            type="button"
            onClick={() => setAdded(true)}
            className={cn(
              "flex h-[39px] flex-1 items-center justify-center border border-dark px-8 py-[11px] text-[13px] font-medium text-black transition-colors duration-300 hover:bg-dark hover:text-white",
              added && "bg-dark text-white"
            )}
          >
            {added ? p.added : p.addToCart}
          </button>
          <Link
            href={`/contact?product=${encodeURIComponent(inquiry)}${variant.sku ? `&sku=${encodeURIComponent(variant.sku)}` : ""}`}
            className="flex h-[39px] flex-1 items-center justify-center bg-dark px-8 py-[11px] text-[14px] font-semibold leading-none tracking-[-0.04em] text-white transition-colors duration-300 hover:bg-accent"
          >
            {p.inquire}
          </Link>
        </div>
      </div>

      {/* Details accordion (node 4217:46921): first row open by default */}
      <div className="flex w-full max-w-[504px] flex-col">
        {details.map((d, i) => {
          const open = openDetail === i;
          return (
            <div key={d.title} className="border-b border-[#ddd]">
              <button
                type="button"
                aria-expanded={open}
                onClick={() => setOpenDetail(open ? null : i)}
                className="group flex w-full items-center justify-between py-2 text-left text-[16px] leading-[1.3] tracking-[-0.04em] text-[#2b2b2b] transition-colors hover:text-accent"
              >
                {term(t, d.title)}
                <span className="relative size-6 shrink-0">
                  <span
                    className={cn(
                      "absolute left-1/2 top-1/2 h-px w-3 -translate-x-1/2 -translate-y-1/2 bg-current"
                    )}
                  />
                  <span
                    className={cn(
                      "absolute left-1/2 top-1/2 h-px w-3 -translate-x-1/2 -translate-y-1/2 bg-current transition-transform duration-300",
                      open ? "rotate-0" : "rotate-90"
                    )}
                  />
                </span>
              </button>
              <div
                className="grid transition-[grid-template-rows] duration-300 ease-out"
                style={{ gridTemplateRows: open ? "1fr" : "0fr" }}
              >
                <div className="overflow-hidden">
                  {d.swatches ? (
                    <SwatchList groups={d.swatches} />
                  ) : (
                    <p className="max-w-[351px] whitespace-pre-line pb-4 text-[14px] leading-[1.3] tracking-[-0.04em] text-[#2b2b2b]">{d.body}</p>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
