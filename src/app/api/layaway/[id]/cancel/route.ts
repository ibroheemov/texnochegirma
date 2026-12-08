import { NextRequest, NextResponse } from "next/server";
import { guardTill, tillShortResponse } from "@/lib/tillGuard";
import { prisma } from "@/lib/prisma";
import { branchWhere, getScope } from "@/lib/scope";
import { LAYAWAY_PAYMENT_CATEGORY } from "@/lib/stats";
import { changeStock } from "@/lib/stock";
import { getMainBranchId } from "@/lib/branches";
import { shiftBlock } from "@/lib/shift";

export async function POST(req: NextRequest, ctx: RouteContext<"/api/layaway/[id]/cancel">) {
  const scope = await getScope();
  if (!scope) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  const { session } = scope;
  const { id } = await ctx.params;

  const order = await prisma.layawayOrder.findFirst({
    where: { id, storeId: session.storeId, ...branchWhere(scope) },
    include: { customer: true },
  });
  if (!order) return NextResponse.json({ error: "Topilmadi" }, { status: 404 });
  const noShift = await shiftBlock(session, order.branchId);
  if (noShift) return noShift;
  if (order.status === "DELIVERED" || order.status === "CANCELED") {
    return NextResponse.json({ error: "Bu buyurtmani bekor qilib bo'lmaydi" }, { status: 400 });
  }

  try {
    await prisma.$transaction((tx) =>
      guardTill(tx, session.storeId, order.branchId, async () => {
        await tx.layawayOrder.update({
          where: { id },
          data: { status: "CANCELED", canceledAt: new Date() },
        });

        // Release the reserved stock back to the warehouse.
        if (order.productId) {
          const branchId = order.branchId ?? (await getMainBranchId(session.storeId, tx));
          await changeStock(tx, { productId: order.productId, branchId, delta: order.qty });
        }

        // Refund whatever the customer had already paid in.
        if (order.paidAmount > 0) {
          await tx.ledgerEntry.create({
            data: {
              storeId: session.storeId,
              branchId: order.branchId,
              direction: "OUT",
              amount: order.paidAmount,
              method: "CASH",
              category: LAYAWAY_PAYMENT_CATEGORY,
              note: `Xaqdorlik bekor qilindi, qaytarildi: ${order.customer.name} — ${order.productName}`,
            },
          });
        }
      })
    );
  } catch (error) {
    return tillShortResponse(error);
  }

  return NextResponse.json({ ok: true });
}
