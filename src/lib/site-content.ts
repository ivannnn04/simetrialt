import { db, tryDb } from "@/lib/db";
import type { Locale } from "@/i18n/config";
import { PROJECTS, type Project } from "@/data/projects";
import { BRANDS, type Brand } from "@/data/brands";
import { PROJECT_SLIDES_IMAGE } from "@/data/project-slides";

/**
 * Editable site content. Everything the admin changes is stored as JSON in the `Setting`
 * table (no schema migration needed) and falls back to the values shipped in the code, so the
 * public site keeps working while no database is reachable.
 *
 *   content:<locale>  flat { "home.hero.text": "..." } overrides over the dictionary
 *   data:projects     Project[]
 *   data:brands       Brand[]
 *   data:slides       { image }  photo behind the projects slider (slide copy lives in content)
 *   site:contacts     SiteContacts
 */

export type ContentOverrides = Record<string, string | string[]>;

export type SiteContacts = {
  phone: string;
  phoneHref: string;
  email: string;
  address: string;
  mapUrl: string;
  instagram: string;
  facebook: string;
  linkedin: string;
  pinterest: string;
  newsletter: string;
  privacyUrl: string;
  cookieUrl: string;
};

export type SlidesData = { image: string };

export const DEFAULT_CONTACTS: SiteContacts = {
  phone: "069 029 606",
  phoneHref: "tel:+37069029606",
  email: "info@simetria.lt",
  address: "Vilnius, Lithuania",
  mapUrl: "https://www.google.com/maps/search/?api=1&query=Simetria+Showroom+Vilnius+Lithuania",
  instagram: "#",
  facebook: "#",
  linkedin: "#",
  pinterest: "#",
  newsletter: "#",
  privacyUrl: "#",
  cookieUrl: "#",
};

export const KEYS = {
  content: (locale: Locale) => `content:${locale}`,
  projects: "data:projects",
  brands: "data:brands",
  slides: "data:slides",
  contacts: "site:contacts",
} as const;

const CACHE_MS = 30_000;
type Rows = Map<string, string>;
let rows: { at: number; value: Rows } | null = null;
let loading: Promise<Rows> | null = null;

/** One query loads every site-content setting (content/data/site keys) instead of one per key. */
async function loadRows(): Promise<Rows> {
  if (rows && Date.now() - rows.at < CACHE_MS) return rows.value;
  if (!loading) {
    loading = tryDb("site settings", () =>
      db.setting.findMany({
        where: { OR: [{ key: { startsWith: "content:" } }, { key: { startsWith: "data:" } }, { key: { startsWith: "site:" } }] },
      })
    )
      .then((list) => {
        const value: Rows = new Map((list ?? []).map((r) => [r.key, r.value]));
        rows = { at: Date.now(), value };
        return value;
      })
      .finally(() => {
        loading = null;
      });
  }
  return loading;
}

/** Reads one JSON setting from the shared cache; `undefined` when unset or the DB is down. */
export async function readSetting<T>(key: string): Promise<T | undefined> {
  const raw = (await loadRows()).get(key);
  if (!raw) return undefined;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return undefined;
  }
}

/** Writes one JSON setting (admin only; throws when the DB is unavailable). */
export async function writeSetting(key: string, value: unknown): Promise<void> {
  const serialized = JSON.stringify(value);
  await db.setting.upsert({ where: { key }, update: { value: serialized }, create: { key, value: serialized } });
  rows = null;
}

export async function deleteSetting(key: string): Promise<void> {
  await db.setting.deleteMany({ where: { key } });
  rows = null;
}

export function clearContentCache() {
  rows = null;
}

// ---------- readers used by the public site ----------

export async function getContentOverrides(locale: Locale): Promise<ContentOverrides> {
  return (await readSetting<ContentOverrides>(KEYS.content(locale))) ?? {};
}

export async function getProjects(): Promise<Project[]> {
  const stored = await readSetting<Project[]>(KEYS.projects);
  return stored && stored.length ? stored : PROJECTS;
}

export async function getProjectBySlug(slug: string): Promise<Project | undefined> {
  return (await getProjects()).find((p) => p.slug === slug);
}

export async function getBrands(): Promise<Brand[]> {
  const stored = await readSetting<Brand[]>(KEYS.brands);
  return stored && stored.length ? stored : BRANDS;
}

export async function getBrandBySlug(slug: string): Promise<Brand | undefined> {
  return (await getBrands()).find((b) => b.slug === slug);
}

export async function getSlides(): Promise<SlidesData> {
  const stored = await readSetting<SlidesData>(KEYS.slides);
  return stored?.image ? stored : { image: PROJECT_SLIDES_IMAGE };
}

export async function getContacts(): Promise<SiteContacts> {
  const stored = await readSetting<Partial<SiteContacts>>(KEYS.contacts);
  return { ...DEFAULT_CONTACTS, ...(stored ?? {}) };
}

/** Everything the client needs at render time (passed through the locale provider). */
export async function getSiteRuntime(locale: Locale) {
  const [overrides, contacts] = await Promise.all([getContentOverrides(locale), getContacts()]);
  return { overrides, contacts };
}
