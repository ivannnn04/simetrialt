import Link from "next/link";
import { db } from "@/lib/db";
import { deriveVariant } from "@/lib/variants";
import { addAccessory, removeAccessory, setAccessoryRequired } from "@/actions/accessories";

/** Admin: accessories / spare parts linked to the design of a product, and the designs this product fits. */
export async function ProductAccessories({ productId }: { productId: string }) {
  const product = await db.product.findUnique({ where: { id: productId }, select: { id: true, name: true, groupKey: true } });
  if (!product) return null;
  const groupKey = product.groupKey ?? deriveVariant(product).groupKey;
  const [own, fits] = await Promise.all([
    db.productAccessory.findMany({ where: { groupKey }, orderBy: [{ required: "desc" }, { sort: "asc" }] }).catch(() => []),
    db.productAccessory.findMany({ where: { accessoryKey: groupKey }, orderBy: { sort: "asc" }, take: 100 }).catch(() => []),
  ]);
  // one representative product per linked design (name, admin link)
  const keys = [...new Set([...own.map((a) => a.accessoryKey), ...fits.map((a) => a.groupKey)])];
  const reps = keys.length
    ? await db.product.findMany({ where: { groupKey: { in: keys } }, distinct: ["groupKey"], orderBy: { priceCents: "asc" }, select: { id: true, name: true, groupKey: true, sku: true } })
    : [];
  const rep = (k: string) => reps.find((r) => r.groupKey === k);
  const title = (k: string) => {
    const r = rep(k);
    return r ? deriveVariant(r).baseName || r.name : k;
  };

  return (
    <section className="mt-10 rounded-md border border-zinc-200 p-5">
      <h2 className="mb-1 text-lg font-semibold">Priedai ir komplektuojančios dalys</h2>
      <p className="mb-4 text-sm text-zinc-500">
        Rodomi šio dizaino (visų variantų) puslapyje. „Būtina“ – reikalinga montavimui ar maitinimui (bėgis, maitinimo blokas…).
      </p>
      {own.length ? (
        <ul className="mb-4 divide-y divide-zinc-100 text-sm">
          {own.map((a) => (
            <li key={a.id} className="flex flex-wrap items-center gap-3 py-2">
              <span className="min-w-0 flex-1">
                {rep(a.accessoryKey) ? (
                  <Link href={`/admin/products/${rep(a.accessoryKey)!.id}`} className="underline">
                    {title(a.accessoryKey)}
                  </Link>
                ) : (
                  <span className="text-zinc-400">{a.accessoryKey} (nerasta)</span>
                )}
              </span>
              <form action={setAccessoryRequired.bind(null, a.id, productId, !a.required)}>
                <button className={a.required ? "rounded bg-amber-100 px-2 py-1 text-amber-900" : "rounded bg-zinc-100 px-2 py-1"}>
                  {a.required ? "Būtina ✓" : "Pasirenkama"}
                </button>
              </form>
              <form action={removeAccessory.bind(null, a.id, productId)}>
                <button className="rounded px-2 py-1 text-red-600 hover:bg-red-50">Pašalinti</button>
              </form>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mb-4 text-sm text-zinc-500">Priedų dar nėra.</p>
      )}
      <form action={addAccessory.bind(null, productId)} className="flex flex-wrap items-center gap-3 text-sm">
        <input name="ref" placeholder="Priedo SKU, slug arba nuoroda" className="h-9 min-w-[260px] flex-1 rounded border border-zinc-300 px-3" />
        <label className="flex items-center gap-2">
          <input type="checkbox" name="required" /> Būtina
        </label>
        <button className="h-9 rounded bg-black px-4 text-white">Pridėti</button>
      </form>
      {fits.length > 0 && (
        <div className="mt-6">
          <h3 className="mb-2 text-sm font-semibold">Šis produktas tinka ({fits.length}):</h3>
          <p className="text-sm text-zinc-600">
            {fits.map((a, i) => (
              <span key={a.id}>
                {i > 0 && ", "}
                {rep(a.groupKey) ? (
                  <Link href={`/admin/products/${rep(a.groupKey)!.id}`} className="underline">
                    {title(a.groupKey)}
                  </Link>
                ) : (
                  a.groupKey
                )}
              </span>
            ))}
          </p>
        </div>
      )}
    </section>
  );
}
