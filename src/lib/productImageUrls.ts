import { prisma } from "./prisma";
import { productImages } from "./productImages";

// Product photos are stored as data URLs in the database, which can be megabytes each. Lists must never carry
// those bytes: they load the rows with `omit: productImageOmit` and then swap in small, cacheable URLs here.
export const productImageOmit = { imageUrl: true, images: true } as const;

type ImageFields = { imageUrl: string | null; images: string[] | null };

function imageUrl(id: string, imagesUpdatedAt: Date, index: number) {
  const version = imagesUpdatedAt.getTime();
  return `/api/products/${id}/image?i=${index}&v=${version}`;
}

/** Adds `imageUrl` / `images` back as URLs to `/api/products/[id]/image` (one cheap query for "has photos?"). */
export async function withImageUrls<T extends { id: string }>(
  products: T[]
): Promise<(T & ImageFields)[]> {
  if (products.length === 0) return [];
  const ids = products.map((p) => p.id);
  const rows = await prisma.$queryRaw<{ id: string; version: Date; has: boolean; n: number }[]>`
    SELECT id,
           "imagesUpdatedAt" AS version,
           ("imageUrl" IS NOT NULL) AS has,
           COALESCE(CASE WHEN jsonb_typeof(images) = 'array' THEN jsonb_array_length(images) ELSE 0 END, 0)::int AS n
    FROM "Product" WHERE id = ANY(${ids})`;
  const info = new Map(rows.map((r) => [r.id, r]));
  return products.map((p) => {
    const row = info.get(p.id);
    if (row && row.n > 0) {
      const urls = Array.from({ length: row.n }, (_, i) => imageUrl(p.id, row.version, i));
      return { ...p, imageUrl: urls[0], images: urls };
    }
    return { ...p, imageUrl: row?.has ? imageUrl(p.id, row.version, 0) : null, images: null };
  });
}

/** For pages that never show photos: keeps the type but drops the bytes. */
export function withoutImages<T>(products: T[]): (T & ImageFields)[] {
  return products.map((p) => ({ ...p, imageUrl: null, images: null }));
}

const OWN_URL = /^\/api\/products\/[^/]+\/image\?(?:i=(\d+)&)?v=\d+$/;

/**
 * Edit forms get photo URLs (see withImageUrls) and send them back when a photo is kept. Turn those back into
 * the stored data; anything else (a newly picked, resized photo) passes through. URLs that match nothing are dropped.
 */
export function resolveSubmittedImages(
  submitted: string[],
  existing: { imageUrl: string | null; images: unknown } | null
): string[] {
  const stored = existing ? productImages(existing) : [];
  const out: string[] = [];
  for (const item of submitted) {
    const own = OWN_URL.exec(item);
    if (!own) {
      out.push(item);
      continue;
    }
    const kept = stored[Number(own[1] ?? 0)];
    if (kept) out.push(kept);
  }
  return out;
}

/** True when saving `next` would change the stored photos, so their cached URLs need a new version. */
export function imagesChanged(next: string[], existing: { imageUrl: string | null; images: unknown }) {
  const stored = productImages(existing);
  return next.length !== stored.length || next.some((image, i) => image !== stored[i]);
}
