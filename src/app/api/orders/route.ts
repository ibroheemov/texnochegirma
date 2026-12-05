import { NextRequest, NextResponse } from "next/server";
import { OrderStatus, PaymentMethod, type Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { branchWhere, getScope } from "@/lib/scope";
import { startOfDay, endOfDay } from "@/lib/stats";

function periodRange(period: string) {
  const now = new Date();
  if (period === "today") return { gte: startOfDay(now), lte: endOfDay(now) };
  if (period === "week") {
    const start = new Date(now);
    start.setDate(start.getDate() - 7);
    return { gte: start, lte: endOfDay(now) };
  }
  if (period === "month") {
    const start = new Date(now);
    start.setMonth(start.getMonth() - 1);
    return { gte: start, lte: endOfDay(now) };
  }
  return undefined;
}

export async function GET(req: NextRequest) {
  const scope = await getScope();
  if (!scope) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  const { session } = scope;

  const { searchParams } = new URL(req.url);
  const status = searchParams.get("status");
  const payment = searchParams.get("payment");
  const courierId = searchParams.get("courierId");
  const period = searchParams.get("period") ?? "all";

  const createdAt = periodRange(period);
  // The branch's own orders (every branch's in the admin's "all branches" view).
  const inPeriod = { storeId: session.storeId, ...branchWhere(scope), ...(createdAt ? { createdAt } : {}) };
  const filters: Prisma.OnlineOrderWhereInput[] = [inPeriod];
  // An unknown status or payment matches nothing.
  if (status && status !== "all") {
    filters.push({ status: { in: Object.values(OrderStatus).filter((value) => value === status) } });
  }
  if (payment && payment !== "all") {
    filters.push({ paymentMethod: { in: Object.values(PaymentMethod).filter((value) => value === payment) } });
  }
  if (courierId && courierId !== "all") filters.push({ courierId });

  // The figures cover the whole period; the list only loads the orders that pass the filters.
  const [counts, orders] = await Promise.all([
    prisma.onlineOrder.groupBy({ by: ["status"], where: inPeriod, _count: { _all: true } }),
    prisma.onlineOrder.findMany({ where: { AND: filters }, orderBy: { createdAt: "desc" }, include: { courier: true } }),
  ]);

  const countOf = (...statuses: OrderStatus[]) =>
    counts.reduce((sum, row) => (statuses.includes(row.status) ? sum + row._count._all : sum), 0);
  const stats = {
    total: countOf(...Object.values(OrderStatus)),
    pending: countOf("PENDING"),
    outForDelivery: countOf("OUT_FOR_DELIVERY"),
    delivered: countOf("DELIVERED"),
    failed: countOf("FAILED", "CANCELED"),
    awaitingDelivery: countOf("PENDING", "CONFIRMED"),
  };

  return NextResponse.json({ orders, stats });
}
