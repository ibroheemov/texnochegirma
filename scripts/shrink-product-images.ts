// One-off: shrinks product photos that were saved at full size (data URLs of several MB) so lists and pages get fast.
//   npx tsx scripts/shrink-product-images.ts          -> dry run, prints what would change
//   npx tsx scripts/shrink-product-images.ts --write  -> saves the smaller photos
// Needs `sharp` (it ships with Next.js). Photos under ~150 KB are left alone.
import sharp from "sharp";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const WRITE = process.argv.includes("--write");
const MAX_SIDE = 1280;
const SKIP_BELOW = 150 * 1024;

async function shrink(dataUrl: string): Promise<string> {
  const match = /^data:([^;,]+);base64,([\s\S]*)$/.exec(dataUrl);
  if (!match) return dataUrl;
  const input = Buffer.from(match[2], "base64");
  if (input.length <= SKIP_BELOW) return dataUrl;
  const output = await sharp(input)
    .rotate()
    .resize({ width: MAX_SIDE, height: MAX_SIDE, fit: "inside", withoutEnlargement: true })
    .flatten({ background: "#ffffff" })
    .jpeg({ quality: 82, mozjpeg: true })
    .toBuffer();
  return output.length < input.length ? `data:image/jpeg;base64,${output.toString("base64")}` : dataUrl;
}

const kb = (bytes: number) => `${Math.round(bytes / 1024)} KB`;

async function main() {
  const products = await prisma.product.findMany({ select: { id: true, name: true, imageUrl: true, images: true } });
  let before = 0;
  let after = 0;
  for (const p of products) {
    const list = Array.isArray(p.images) ? (p.images as unknown[]).filter((u): u is string => typeof u === "string") : [];
    const source = list.length ? list : p.imageUrl ? [p.imageUrl] : [];
    if (source.length === 0) continue;
    const next = await Promise.all(source.map(shrink));
    const sizeBefore = source.reduce((sum, u) => sum + u.length, 0) + (list.length ? (p.imageUrl?.length ?? 0) : 0);
    const sizeAfter = next.reduce((sum, u) => sum + u.length, 0);
    before += sizeBefore;
    after += sizeAfter;
    const changed = next.some((u, i) => u !== source[i]) || (list.length === 1 && !!p.imageUrl);
    console.log(`${changed ? "→" : "·"} ${p.name}: ${kb(sizeBefore)} -> ${kb(sizeAfter)}`);
    if (WRITE && changed) {
      await prisma.product.update({
        where: { id: p.id },
        data: {
          imageUrl: next[0] ?? null,
          // The first photo lives in imageUrl; the list is only kept for several photos.
          images: next.length > 1 ? next : undefined,
          imagesUpdatedAt: new Date(),
        },
      });
      if (next.length <= 1) await prisma.$executeRaw`UPDATE "Product" SET images = NULL WHERE id = ${p.id}`;
    }
  }
  console.log(`\nTotal ${kb(before)} -> ${kb(after)}${WRITE ? " (saved)" : " (dry run, use --write to save)"}`);
}

main().finally(() => prisma.$disconnect());
