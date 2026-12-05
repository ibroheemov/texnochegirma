import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getScope } from "@/lib/scope";
import { setStock } from "@/lib/stock";
import { syncUsdPrices } from "@/lib/usdRate";
import { installmentMarkupsForStorage } from "@/lib/installment";
import { imagesChanged, productImageOmit, resolveSubmittedImages } from "@/lib/productImageUrls";

export async function PATCH(req: NextRequest, ctx: RouteContext<"/api/products/[id]">) {
  const scope = await getScope();
  if (!scope) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  const { session } = scope;
  const { id } = await ctx.params;

  const body = await req.json();
  const product = await prisma.product.findFirst({ where: { id, storeId: session.storeId } });
  if (!product) return NextResponse.json({ error: "Topilmadi" }, { status: 404 });

  // Prices were synced when the list loaded; re-sync so a manual edit is based
  // on the current rate.
  await syncUsdPrices(session.storeId);
  // Kept photos come back as URLs (see withImageUrls); swap them for the stored data.
  const images = resolveSubmittedImages(
    Array.isArray(body.images) ? body.images.filter((u: unknown) => typeof u === "string") : [],
    product
  );

  // The edit form sends its own currency + rate, same as creating a product —
  // this is what lets switching a product into (or out of) Dollar mode while
  // editing it actually take effect, instead of only working at creation time.
  const currency = body.currency === "usd" ? "usd" : "som";
  const usdRate = currency === "usd" && Number(body.usdRate) > 0 ? Number(body.usdRate) : null;

  // The stock field is the active branch's count. In the "all branches" view it shows the store total and can't be
  // changed there, since it isn't clear which branch the difference belongs to.
  const stockQty = body.stock === undefined ? null : Number(body.stock);
  if (stockQty !== null && !scope.branchId && stockQty !== product.stock) {
    return NextResponse.json({ error: "Qoldiqni o‘zgartirish uchun avval filialni tanlang" }, { status: 400 });
  }
  const updated = await prisma.$transaction(async (tx) => {
    if (stockQty !== null && scope.branchId) await setStock(tx, { productId: id, branchId: scope.branchId, qty: stockQty });
    return tx.product.update({
      where: { id },
      data: {
        name: body.name,
        sku: body.sku,
        price: Number(body.price),
        costPrice: Number(body.costPrice ?? 0),
        lowStockAt: Number(body.lowStockAt ?? 3),
        categoryId: body.categoryId || null,
        imageUrl: images[0] ?? null,
        // The first photo already lives in imageUrl; only keep the list when there are several.
        images: images.length > 1 ? images : Prisma.JsonNull,
        imagesUpdatedAt: imagesChanged(images, product) ? new Date() : undefined,
        unit: body.unit || "dona",
        barcodePrice: body.barcodePrice ? Number(body.barcodePrice) : null,
        onSale: Boolean(body.onSale),
        salePrice: body.onSale && body.salePrice ? Number(body.salePrice) : null,
        usdRate,
        installmentMarkups: installmentMarkupsForStorage(body.installmentMarkups) ?? Prisma.JsonNull,
        // A hand-saved price is the new truth: drop the dollar bases so syncUsdPrices re-derives them.
        priceUsd: null,
        salePriceUsd: null,
        barcodePriceUsd: null,
      },
      omit: productImageOmit,
    });
  });

  return NextResponse.json({ product: updated });
}

export async function DELETE(_req: NextRequest, ctx: RouteContext<"/api/products/[id]">) {
  const scope = await getScope();
  if (!scope) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  const { session } = scope;
  const { id } = await ctx.params;

  const product = await prisma.product.findFirst({ where: { id, storeId: session.storeId } });
  if (!product) return NextResponse.json({ error: "Topilmadi" }, { status: 404 });

  // The catalog is shared: deleting removes the product from every branch, so not while another branch still has it.
  const elsewhere = await prisma.branchStock.findMany({
    where: { productId: id, qty: { not: 0 }, ...(scope.branchId ? { branchId: { not: scope.branchId } } : {}) },
    select: { qty: true, branch: { select: { name: true } } },
  });
  if (elsewhere.length > 0) {
    const where = elsewhere.map((row) => `${row.branch.name}: ${row.qty}`).join(", ");
    return NextResponse.json(
      { error: `Bu mahsulot boshqa filialda bor (${where}). Avval u yerdagi qoldiqni tugating.` },
      { status: 409 }
    );
  }

  try {
    await prisma.product.delete({ where: { id } });
  } catch {
    return NextResponse.json(
      { error: "Bu mahsulot sotuvlarda ishlatilgan, o'chirib bo'lmaydi" },
      { status: 409 }
    );
  }
  return NextResponse.json({ ok: true });
}
