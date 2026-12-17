"use client";

import Link from "@/components/ui/Link";
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { useLocale, useT } from "@/i18n/client";
import { LOCALES, LOCALE_LABELS, stripLocale, switchLocale } from "@/i18n/config";
import { term, type Dictionary } from "@/i18n/dictionaries";
import { cn } from "@/lib/cn";
import { BurgerIcon, CaretIcon, CloseIcon, SearchIcon, UserIcon, Wordmark } from "@/components/ui/Icons";
import { connectAccount, useAlbums } from "@/lib/albums-store";
import { loadAccount, useAccount } from "@/lib/account-client";
import { Photo } from "@/components/ui/Photo";
import { SearchPanel } from "@/components/site/SearchPanel";

type MenuGroup = { heading: string; items: string[] };
type Category = { label: string; groups: MenuGroup[] };

// Content of the Products mega-menu (Figma "Header Nav Bar / open menu").
const CATEGORIES: Category[] = [
  {
    label: "Lighting",
    groups: [
      {
        heading: "INDOOR LIGHTING",
        items: [
          "All Lamps", "Pendant Lights", "Ceiling Lights", "Wall Lights", "Table Lights", "Floor Lamps",
          "Recessed Lights", "Spotlights", "Systems", "Profile", "Rechargeable lights", "Accessories",
        ],
      },
      {
        heading: "OUTDOOR LIGHTING",
        items: [
          "Spotlights", "Ceiling lights", "Wall lights", "Bollards", "Recessed lights", "Floor lamps",
          "Pendant lights", "Rechargeable lights", "Accessories",
        ],
      },
    ],
  },
  {
    label: "Furniture",
    groups: [
      { heading: "LIVING", items: ["All Furniture", "Sofas", "Armchairs", "Coffee tables", "Shelving", "Sideboards", "Beds", "Accessories"] },
      { heading: "DINING & WORK", items: ["Dining tables", "Chairs", "Bar stools", "Desks", "Office chairs", "Accessories"] },
    ],
  },
  {
    label: "Decor",
    groups: [
      { heading: "DECOR", items: ["All Decor", "Mirrors", "Rugs", "Vases & objects", "Textiles", "Wall art"] },
    ],
  },
];

const menuCards = (t: Dictionary) => [
  { title: t.nav.cards.icons, image: "/images/menu/icons.jpg", href: "/catalogue" },
  { title: t.nav.cards.outlet, image: "/images/menu/outlet.jpg", href: "/outlet" },
];

const leftLinks = (t: Dictionary) => [
  { label: t.nav.services, href: "/services" },
  { label: t.nav.projects, href: "/projects" },
  { label: t.nav.brands, href: "/brands" },
  { label: t.nav.outlet, href: "/outlet" },
];

const rightLinks = (t: Dictionary) => [
  { label: t.nav.about, href: "/about" },
  { label: t.nav.contacts, href: "/contact" },
];

/** EN / LT switch that keeps the current page, query and hash. */
function LanguageSwitch({ className, light }: { className?: string; light: boolean }) {
  const locale = useLocale();
  const t = useT();
  const pathname = usePathname();
  return (
    <div className={cn("flex items-center gap-1.5 text-[14px] leading-none tracking-[-0.04em]", className)} aria-label={t.nav.language}>
      {LOCALES.map((l, i) => (
        <span key={l} className="flex items-center gap-1.5">
          {i > 0 && <span className={cn(light ? "text-white/40" : "text-tertiary")}>/</span>}
          <a
            href={switchLocale(pathname, l)}
            hrefLang={l}
            lang={l}
            aria-current={l === locale ? "true" : undefined}
            onClick={(e) => {
              // Full navigation: "/lt/x" and "/x" share the same route tree, so a client-side push
              // keeps the already-rendered layouts (and their locale) instead of re-rendering them.
              e.preventDefault();
              window.location.assign(switchLocale(pathname, l, window.location.search + window.location.hash));
            }}
            className={cn(
              "ul-link transition-colors",
              l === locale ? (light ? "text-white" : "text-black") : light ? "text-white/60 hover:text-white" : "text-secondary hover:text-accent"
            )}
          >
            {LOCALE_LABELS[l]}
          </a>
        </span>
      ))}
    </div>
  );
}

export type HeaderAccount = { signedIn: boolean; albums: number; name?: string };

const CATEGORY_SLUGS: Record<string, string> = { Lighting: "lighting", Furniture: "furniture", Decor: "decor", "Decor (Accessories)": "decor" };

/** Typologies without a menu item of their own, listed under the closest item ("Coffee tables" also opens side tables). */
const ITEM_ALSO: Record<string, Record<string, string[]>> = {
  furniture: {
    Armchairs: ["Poufs", "Sun loungers"],
    "Coffee tables": ["Side tables"],
    Chairs: ["Benches"],
    "Bar stools": ["Stools"],
    "Dining tables": ["Meeting tables"],
    Beds: ["Bed bases", "Mattresses"],
    Accessories: ["Sunshades", "Parasols", "Pavilions", "Planters", "Outdoor kitchens"],
  },
  decor: { Textiles: ["Pillows", "Duvets", "Toppers", "Protectors"] },
};

/** "All …" items open the category; every other item also preselects its typology filter (and its related typologies). */
function catalogueHref(category: string, item?: string) {
  const slug = CATEGORY_SLUGS[category] ?? category.toLowerCase();
  const params = new URLSearchParams({ category: slug });
  if (item && !/^all\b/i.test(item)) for (const t of [item, ...(ITEM_ALSO[slug]?.[item] ?? [])]) params.append("typology", t);
  return `/catalogue?${params.toString()}`;
}

type Props = {
  /** overlay: transparent over a dark hero (white text); solid: cream bar with black text. */
  variant?: "overlay" | "solid";
  account?: HeaderAccount;
};

export function HeaderClient({ variant = "solid" }: Props) {
  const t = useT();
  const LEFT_LINKS = leftLinks(t);
  const RIGHT_LINKS = rightLinks(t);
  const MENU_CARDS = menuCards(t);
  // Signed-in customer and their albums (loaded from the account once per page)
  const status = useAccount();
  const albumsState = useAlbums();
  const albums = status?.signedIn ? albumsState : [];
  const account = { signedIn: Boolean(status?.signedIn) };
  useEffect(() => {
    if (status) void connectAccount(status);
  }, [status]);
  // sign-in / sign-out happen through in-app navigations: re-check on every page change
  const routePath = usePathname();
  useEffect(() => {
    void loadAccount(true);
  }, [routePath]);
  const accountLinks = [
    ...RIGHT_LINKS,
    { label: t.nav.myAlbums(albums.length), href: "/account/albums" },
    { label: account.signedIn ? t.nav.account : t.nav.signIn, href: account.signedIn ? "/account" : "/account/login" },
  ];
  const [open, setOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [mobileProducts, setMobileProducts] = useState(false);
  const [mobileCategory, setMobileCategory] = useState<number | null>(0);
  const [searchOpen, setSearchOpen] = useState(false);
  const [active, setActive] = useState(0);
  // The mega-menu stays mounted; its height follows the measured content so both
  // opening and switching categories animate smoothly.
  const panelRef = useRef<HTMLDivElement>(null);
  const [panelHeight, setPanelHeight] = useState(0);
  const searchRef = useRef<HTMLDivElement>(null);
  const [searchHeight, setSearchHeight] = useState(0);
  useEffect(() => {
    const el = panelRef.current;
    const se = searchRef.current;
    if (!el || !se) return;
    const ro = new ResizeObserver(() => {
      setPanelHeight(el.offsetHeight);
      setSearchHeight(se.offsetHeight);
    });
    ro.observe(el);
    ro.observe(se);
    return () => ro.disconnect();
  }, []);
  const closeSearch = () => setSearchOpen(false);
  useEffect(() => {
    if (!mobileOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMobileOpen(false);
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener("keydown", onKey);
    };
  }, [mobileOpen]);

  // Compare against the path without the locale prefix ("/lt/services" → "/services").
  const pathname = stripLocale(usePathname());
  const solid = variant === "solid" || open || searchOpen;
  // Figma "Link header": default black/white, hover = underline, active page = accent.
  const isActive = (href: string) => {
    const path = href.split("?")[0];
    return path !== "/" && (pathname === path || pathname.startsWith(`${path}/`));
  };
  const link = (active: boolean, red = false) =>
    cn(
      "ul-link flex h-4 items-center gap-1 text-[14px] leading-none tracking-[-0.04em] whitespace-nowrap",
      red ? "text-brand" : active ? "text-accent" : solid ? "text-black" : "text-white"
    );

  return (
    <header
      className={cn(
        "z-50 w-full transition-colors duration-300",
        variant === "overlay" ? "absolute left-0 top-0" : "relative",
        solid ? "bg-cream" : "bg-transparent"
      )}
      onMouseLeave={() => setOpen(false)}
    >
      {/* The bar keeps its own background so the search backdrop never dims it */}
      <div className={cn("relative z-30 w-full transition-colors duration-300", solid ? "bg-cream" : "bg-transparent")}>
        <div className="mx-auto flex h-[76px] w-full max-w-[1440px] items-center justify-between px-4 py-6 md:px-10">
        <nav className="hidden w-[450px] items-center gap-6 min-[1200px]:flex">
          <button
            type="button"
            onMouseEnter={() => {
              setOpen(true);
              setSearchOpen(false);
            }}
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
            className={link(open || isActive("/catalogue"))}
          >
            {t.nav.products}
            <CaretIcon className={cn("transition-transform", open && "rotate-180")} />
          </button>
          {LEFT_LINKS.map((l) => (
            <Link key={l.label} href={l.href} className={link(isActive(l.href), searchOpen && l.href === "/outlet")} onMouseEnter={() => setOpen(false)}>
              {l.label}
            </Link>
          ))}
        </nav>

        <Link href="/" className={cn("leading-none", solid ? "text-brand" : "text-white")} aria-label={t.nav.home}>
          <Wordmark />
        </Link>

        <nav className="hidden w-[450px] items-center justify-end gap-6 min-[1200px]:flex">
          {RIGHT_LINKS.map((l) => (
            <Link key={l.label} href={l.href} className={link(isActive(l.href))} onMouseEnter={() => setOpen(false)}>
              {l.label}
            </Link>
          ))}
          {accountLinks.slice(RIGHT_LINKS.length).map((l) => (
            <Link key={l.label} href={l.href} className={link(isActive(l.href))} onMouseEnter={() => setOpen(false)}>
              {l.label}
            </Link>
          ))}
          <button
            type="button"
            onMouseEnter={() => setOpen(false)}
            onClick={() => {
              setOpen(false);
              setSearchOpen((v) => !v);
            }}
            aria-expanded={searchOpen}
            aria-label={t.nav.search}
            title={t.nav.search}
            className={cn(link(searchOpen), "!h-auto transition-colors hover:text-accent")}
          >
            <SearchIcon className="size-5" />
          </button>
          <LanguageSwitch light={!solid} />
        </nav>

        {/* Mobile: search and account as icons, everything else behind the burger */}
        <div className={cn("flex items-center gap-3 min-[400px]:gap-4 min-[1200px]:hidden", solid ? "text-black" : "text-white")}>
          <LanguageSwitch light={!solid} className="mr-1" />
          <button
            type="button"
            aria-label={t.nav.search}
            aria-expanded={searchOpen}
            onClick={() => {
              setMobileOpen(false);
              setSearchOpen((v) => !v);
            }}
            className="transition-colors hover:text-accent"
          >
            <SearchIcon />
          </button>
          <Link href={account.signedIn ? "/account" : "/account/login"} aria-label={t.nav.account} className="transition-colors hover:text-accent">
            <UserIcon />
          </Link>
          <button
            type="button"
            aria-label={t.nav.menu}
            aria-expanded={mobileOpen}
            onClick={() => {
              setSearchOpen(false);
              setMobileOpen(true);
            }}
            className="transition-colors hover:text-accent"
          >
            <BurgerIcon />
          </button>
        </div>
      </div>
      </div>

      {/* Products mega-menu — Figma node 4217:46020 */}
      <div
        className={cn(
          "absolute left-0 right-0 top-[76px] z-20 hidden overflow-hidden bg-cream transition-[height,opacity] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] min-[1200px]:block",
          !open && "pointer-events-none"
        )}
        style={{ height: open ? panelHeight : 0, opacity: open ? 1 : 0 }}
        aria-hidden={!open}
        inert={!open}
      >
        <div ref={panelRef} className="border-t border-line">
          <div className="mx-auto flex max-w-[1440px] items-start justify-between">
            <div className="flex flex-1 items-stretch">
              <div className="flex w-[211px] shrink-0 flex-col gap-6 border-r border-line p-10">
                <p className="text-[16px] leading-[1.3] tracking-[-0.04em] text-secondary">{t.nav.category}</p>
                <ul className="flex flex-col gap-1.5">
                  {CATEGORIES.map((cat, i) => (
                    <li key={cat.label}>
                      <button
                        type="button"
                        onMouseEnter={() => setActive(i)}
                        onClick={() => setActive(i)}
                        className={cn(
                          "w-full py-2 text-left text-[18px] leading-none tracking-[-0.04em] transition-colors duration-300",
                          i === active ? "font-semibold text-black" : "font-medium text-secondary hover:text-accent"
                        )}
                      >
                        {term(t, cat.label)}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
              <div key={active} className="menu-fade flex flex-1 items-stretch">
                {CATEGORIES[active].groups.map((group) => (
                  <div key={group.heading} className="flex flex-1 flex-col gap-6 border-r border-line p-10">
                    <p className="text-[16px] leading-[1.3] tracking-[-0.04em] text-secondary">{term(t, group.heading)}</p>
                    <ul className="flex flex-col gap-1.5">
                      {group.items.map((item) => (
                        <li key={item}>
                          <Link
                            href={catalogueHref(CATEGORIES[active].label, item)}
                            onClick={() => setOpen(false)}
                            className="block py-2 text-[18px] font-medium leading-none tracking-[-0.04em] text-black transition-colors duration-300 hover:text-accent"
                          >
                            {term(t, item)}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </div>
            <div className="flex shrink-0 gap-[10px] px-10 pt-10 pb-10">
              {MENU_CARDS.map((card) => (
                <Link key={card.title} href={card.href} onClick={() => setOpen(false)} className="flex w-[250px] flex-col gap-2">
                  <Photo src={card.image} className="h-[270px] w-full" />
                  <p className="text-[15px] leading-[1.4] tracking-[-0.04em] text-black">{card.title}</p>
                </Link>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Search panel (Figma 4217:47301): slides down under the nav bar; the page behind is dimmed */}
      <div
        className={cn(
          "absolute left-0 right-0 top-[76px] z-20 overflow-hidden bg-cream transition-[height,opacity] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]",
          !searchOpen && "pointer-events-none"
        )}
        style={{ height: searchOpen ? searchHeight : 0, opacity: searchOpen ? 1 : 0 }}
        aria-hidden={!searchOpen}
        inert={!searchOpen}
      >
        <div ref={searchRef} className="border-t border-line">
          <SearchPanel open={searchOpen} onClose={closeSearch} />
        </div>
      </div>
      <div
        className={cn(
          "fixed inset-0 z-10 bg-black/30 transition-opacity duration-500",
          searchOpen ? "opacity-100" : "pointer-events-none opacity-0"
        )}
        onClick={closeSearch}
        aria-hidden
      />

      {/* Mobile menu: full-screen white sheet */}
      {mobileOpen && (
        <div className="fixed inset-0 z-[80] flex flex-col bg-white text-black menu-fade min-[1200px]:hidden" role="dialog" aria-modal="true" aria-label={t.nav.menu}>
          <div className="flex h-[76px] items-center justify-between px-4 md:px-10">
            <Link href="/" aria-label={t.nav.home} onClick={() => setMobileOpen(false)} className="text-brand">
              <Wordmark />
            </Link>
            <button type="button" aria-label={t.nav.closeMenu} onClick={() => setMobileOpen(false)} className="transition-colors hover:text-accent">
              <CloseIcon />
            </button>
          </div>
          <nav className="flex flex-1 flex-col overflow-y-auto px-4 pb-10 pt-6 md:px-10">
            <ul className="flex flex-col">
              {/* Products: accordion with the mega-menu categories and their sub-items */}
              <li className="border-b border-line">
                <button
                  type="button"
                  aria-expanded={mobileProducts}
                  onClick={() => setMobileProducts((v) => !v)}
                  className={cn(
                    "flex w-full items-center justify-between py-5 text-left text-[24px] font-medium leading-none tracking-[-0.04em]",
                    isActive("/catalogue") ? "text-accent" : "text-black"
                  )}
                >
                  {t.nav.products}
                  <CaretIcon className={cn("size-5 transition-transform duration-300", mobileProducts && "rotate-180")} />
                </button>
                <div className="grid transition-[grid-template-rows] duration-300 ease-out" style={{ gridTemplateRows: mobileProducts ? "1fr" : "0fr" }}>
                  <div className="overflow-hidden">
                    <ul className="flex flex-col gap-2 pb-5">
                      {CATEGORIES.map((c, i) => (
                        <li key={c.label} className="border-t border-line/60 first:border-t-0">
                          <button
                            type="button"
                            aria-expanded={mobileCategory === i}
                            onClick={() => setMobileCategory((v) => (v === i ? null : i))}
                            className="flex w-full items-center justify-between py-3 text-left text-[18px] font-medium leading-none tracking-[-0.04em] text-black"
                          >
                            {term(t, c.label)}
                            <CaretIcon className={cn("transition-transform duration-300", mobileCategory === i && "rotate-180")} />
                          </button>
                          <div className="grid transition-[grid-template-rows] duration-300 ease-out" style={{ gridTemplateRows: mobileCategory === i ? "1fr" : "0fr" }}>
                            <div className="overflow-hidden">
                              <div className="flex flex-col gap-4 pb-4">
                                {c.groups.map((g) => (
                                  <div key={g.heading} className="flex flex-col gap-2">
                                    <p className="text-[12px] tracking-[-0.04em] text-secondary">{term(t, g.heading)}</p>
                                    <ul className="flex flex-col">
                                      {g.items.map((item) => (
                                        <li key={item}>
                                          <Link
                                            href={catalogueHref(c.label, item)}
                                            onClick={() => setMobileOpen(false)}
                                            className="block py-2 text-[16px] leading-none tracking-[-0.04em] text-[#2b2b2b] hover:text-accent"
                                          >
                                            {term(t, item)}
                                          </Link>
                                        </li>
                                      ))}
                                    </ul>
                                  </div>
                                ))}
                              </div>
                            </div>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </li>
              {[...LEFT_LINKS, ...RIGHT_LINKS, { label: t.nav.myAlbums(albums.length), href: "/account/albums" }].map((l) => (
                <li key={l.label} className="border-b border-line">
                  <Link
                    href={l.href}
                    onClick={() => setMobileOpen(false)}
                    className={cn("flex items-center justify-between py-5 text-[24px] font-medium leading-none tracking-[-0.04em]", isActive(l.href) ? "text-accent" : "text-black")}
                  >
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </div>
      )}
    </header>
  );
}
