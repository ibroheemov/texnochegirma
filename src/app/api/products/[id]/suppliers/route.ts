import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";

/** Who a product was received from. A product has no supplier of its own: the link is its goods receipts. */
export async function GET(_req: NextRequest, ctx: RouteContext<"/api/products/[id]/suppliers">) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  const { id } = await ctx.params;

  // Newest first, each supplier once. The catalog is shared, so receipts of every branch count.
  const receipts = await prisma.goodsReceipt.findMany({
    where: { storeId: session.storeId, productId: id },
    orderBy: { createdAt: "desc" },
    select: { supplier: { select: { id: true, name: true } } },
  });
  const suppliers = [...new Map(receipts.map((r) => [r.supplier.id, r.supplier])).values()];

  return NextResponse.json({ suppliers });
}
