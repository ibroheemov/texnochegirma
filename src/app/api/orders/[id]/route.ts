import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { guardTill, tillShortResponse } from "@/lib/tillGuard";
import { prisma } from "@/lib/prisma";
import { branchWhere, getScope } from "@/lib/scope";
import { recordSaleForDeliveredOrder, revertSaleForOrder } from "@/lib/orderSales";
import { shiftBlock } from "@/lib/shift";

export async function PATCH(req: NextRequest, ctx: RouteContext<"/api/orders/[id]">) {
  const scope = await getScope();
  if (!scope) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  const { session } = scope;
  const { id } = await ctx.params;
  const order = await prisma.onlineOrder.findFirst({ where: { id, storeId: session.storeId, ...branchWhere(scope) } });
  if (!order) return NextResponse.json({ error: "Topilmadi" }, { status: 404 });

  const VALID_STATUSES = ["PENDING", "CONFIRMED", "OUT_FOR_DELIVERY", "DELIVERED", "CANCELED", "FAILED"];
  const body = await req.json();

  const data: Prisma.OnlineOrderUncheckedUpdateInput = {};
  if (body.status !== undefined) {
    if (!VALID_STATUSES.includes(body.status)) {
      return NextResponse.json({ error: "Noto'g'ri status" }, { status: 400 });
    }
    data.status = body.status;
  }
  if (body.courierId !== undefined) {
    // The courier has to work in the order's branch (or not be placed in a branch yet).
    if (body.courierId) {
      const courier = await prisma.employee.findFirst({
        where: {
          id: String(body.courierId),
          storeId: session.storeId,
          ...(order.branchId ? { OR: [{ branchId: order.branchId }, { branchId: null }] } : {}),
        },
        select: { id: true },
      });
      if (!courier) return NextResponse.json({ error: "Kuryer bu filialda emas" }, { status: 400 });
    }
    data.courierId = body.courierId || null;
  }

  const statusChanged = data.status !== undefined && data.status !== order.status;

  // Marking an online order delivered (or taking that back) takes or refunds money; an order from Kassa is already paid.
  if (statusChanged && order.source !== "POS" && (data.status === "DELIVERED" || order.status === "DELIVERED")) {
    const noShift = await shiftBlock(session, order.branchId);
    if (noShift) return noShift;
  }

  let updated;
  try {
    updated = await prisma.$transaction((tx) =>
      guardTill(tx, session.storeId, order.branchId, async () => {
        if (statusChanged) {
          // Compare-and-set on the old status so a double click can't record the sale twice.
          const { count } = await tx.onlineOrder.updateMany({ where: { id, status: order.status }, data });
          if (count === 0) return null;

          if (data.status === "DELIVERED") {
            await recordSaleForDeliveredOrder(tx, order);
          } else if (order.status === "DELIVERED") {
            await revertSaleForOrder(tx, order);
          }
          return tx.onlineOrder.findUniqueOrThrow({ where: { id } });
        }
        return tx.onlineOrder.update({ where: { id }, data });
      })
    );
  } catch (error) {
    return tillShortResponse(error);
  }
  if (!updated) return NextResponse.json({ error: "Buyurtma holati allaqachon o'zgartirilgan" }, { status: 409 });

  return NextResponse.json({ order: updated });
}
