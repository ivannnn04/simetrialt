/**
 * Temporary stand-in for every photo on the site until real imagery is added.
 * Override with NEXT_PUBLIC_PLACEHOLDER_IMAGE, or set it to an empty string to
 * fall back to the per-section files under public/images.
 */
const DEFAULT = "https://unsplash.com/photos/9M66C_w_ToM/download?force=true&w=1920";

const env = process.env.NEXT_PUBLIC_PLACEHOLDER_IMAGE;
export const PLACEHOLDER_IMAGE: string | null = env === undefined ? DEFAULT : env || null;

/**
 * Built-in /images/… slots are served by app/images/[...path]: the photo chosen in the admin, or the
 * placeholder while the slot is empty. Real photos (uploads, imports) are used as they are.
 */
export const photoSrc = (src: string): string => src;

/** Temporary product photo for every catalogue item without its own images. */
const PRODUCT_DEFAULT = "https://lampandlight.com/cdn/shop/files/3601411_dicut_on1.png?v=1783151132";
const productEnv = process.env.NEXT_PUBLIC_PRODUCT_PLACEHOLDER_IMAGE;
export const PRODUCT_PLACEHOLDER_IMAGE: string | null = productEnv === undefined ? PRODUCT_DEFAULT : productEnv || null;

/** Real catalogue products that have no photo yet: a neutral "photo coming soon" image instead of a stand-in product photo. */
export const NO_PHOTO_IMAGE = "/no-photo.svg";
