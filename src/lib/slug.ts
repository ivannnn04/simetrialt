export function slugify(input: string): string {
  return input
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

/** Price shown in the shop: nothing for a product without a list price (the pages say "price on request"). */
export function shopPrice(cents: number, currency = "EUR"): string {
  return cents > 0 ? formatPrice(cents, currency) : "";
}

export function formatPrice(cents: number, currency = "EUR"): string {
  return new Intl.NumberFormat("lt-LT", { style: "currency", currency }).format(
    cents / 100
  );
}
