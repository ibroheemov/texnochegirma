import { NextRequest, NextResponse } from "next/server";
import { guardTill, tillShortResponse } from "@/lib/tillGuard";
import { prisma } from "@/lib/prisma";
import { branchWhere, getScope } from "@/lib/scope";
import { shiftBlock } from "@/lib/shift";
import { cardBalance, mixedSaleParts } from "@/lib/tillBalance";
import { BALANCE_CORRECTION_CATEGORY, SUPPLIER_PAYMENT_CATEGORY, SALE_CANCEL_CATEGORY } from "@/lib/stats";

function periodStart(period: string) {
  const now = new Date();
  const start = new Date(now);
  if (period === "today") {
    start.setHours(0, 0, 0, 0);
  } else if (period === "week") {
    start.setDate(start.getDate() - 7);
  } else if (period === "month") {
    start.setMonth(start.getMonth() - 1);
  } else {
    return null;
  }
  return start;
}

export async function GET(req: NextRequest) {
  const scope = await getScope();
  if (!scope) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  const { session } = scope;

  const { searchParams } = new URL(req.url);
  const period = searchParams.get("period") ?? "month";
  const start = periodStart(period);

  const cashEntries = await prisma.ledgerEntry.findMany({
    where: { storeId: session.storeId, ...branchWhere(scope), ...(start ? { createdAt: { gte: start } } : {}) },
    orderBy: { createdAt: "desc" },
    include: { sale: { include: { customer: true } } },
    take: 200,
  });

  // A sale paid wholly by nasiya (or a deferred third-party method) moves no money, so it has no entry of its own. It
  // is still a receipt (Kassa counts it), so it is listed here as a row with no cash movement. The totals below stay
  // on `cashEntries`: these rows are not income.
  const moneylessSales = await prisma.sale.findMany({
    where: {
      storeId: session.storeId,
      ...branchWhere(scope),
      ledgerEntry: { is: null },
      ...(start ? { createdAt: { gte: start } } : {}),
    },
    orderBy: { createdAt: "desc" },
    include: { customer: true },
    take: 200,
  });
  const noCashRows = moneylessSales.map((sale) => {
    const { customer, ...saleFields } = sale;
    return {
      id: `sale-${sale.id}`,
      storeId: sale.storeId,
      branchId: sale.branchId,
      saleId: sale.id,
      direction: "IN" as const,
      amount: sale.total,
      method: sale.paymentMethod,
      category: null,
      note: null,
      createdAt: sale.createdAt,
      noCash: true,
      sale: { ...saleFields, customer },
    };
  });
  const entries = [...cashEntries, ...noCashRows]
    .sort((x, y) => y.createdAt.getTime() - x.createdAt.getTime())
    .slice(0, 200);

  // Money that actually moved in the period; balance corrections are not income or spending.
  const moved = cashEntries.filter((e) => e.category !== BALANCE_CORRECTION_CATEGORY);
  const cashIn = moved.filter((e) => e.method === "CASH" && e.direction === "IN").reduce((s, e) => s + e.amount, 0);
  const cashOut = moved.filter((e) => e.method === "CASH" && e.direction === "OUT").reduce((s, e) => s + e.amount, 0);
  const cardIn = moved.filter((e) => e.method === "CARD" && e.direction === "IN").reduce((s, e) => s + e.amount, 0);
  const cardOut = moved.filter((e) => e.method === "CARD" && e.direction === "OUT").reduce((s, e) => s + e.amount, 0);
  const mixedIn = moved.filter((e) => e.method === "MIXED" && e.direction === "IN").reduce((s, e) => s + e.amount, 0);
  const customIn = moved.filter((e) => e.method === "CUSTOM" && e.direction === "IN").reduce((s, e) => s + e.amount, 0);

  // "Naqd qoldiq" / "Karta qoldiq" are a running all-time balance, not scoped
  // to the selected period, so they're computed separately from `entries`.
  const tillScope = { storeId: session.storeId, ...branchWhere(scope) };
  const [cashInAllAgg, cashOutAllAgg, handedOverAllAgg, mixedAll, card] = await Promise.all([
    prisma.ledgerEntry.aggregate({ where: { ...tillScope, method: "CASH", direction: "IN" }, _sum: { amount: true } }),
    prisma.ledgerEntry.aggregate({ where: { ...tillScope, method: "CASH", direction: "OUT" }, _sum: { amount: true } }),
    prisma.cashHandover.aggregate({
      where: { ...tillScope, status: "APPROVED" },
      _sum: { cashAmount: true, difference: true },
    }),
    mixedSaleParts(prisma, tillScope),
    cardBalance(prisma, tillScope),
  ]);
  // Cash removed from the till, plus confirmed shortages / surpluses from shift counts (see lib/cashHandover.ts).
  const cash =
    (cashInAllAgg._sum.amount ?? 0) +
    mixedAll.cash -
    (cashOutAllAgg._sum.amount ?? 0) -
    (handedOverAllAgg._sum.cashAmount ?? 0) +
    (handedOverAllAgg._sum.difference ?? 0);

  const creditOutstanding = await prisma.creditLedger.aggregate({
    // Customers and their nasiya are shared by the store, so this stays store-wide.
    where: { storeId: session.storeId },
    _sum: { totalAmount: true, paidAmount: true },
  });
  const creditTotal = creditOutstanding._sum.totalAmount ?? 0;
  const creditPaid = creditOutstanding._sum.paidAmount ?? 0;

  const pendingSettlementsAgg = await prisma.thirdPartySettlement.aggregate({
    where: { storeId: session.storeId, ...branchWhere(scope), received: false },
    _sum: { amount: true },
  });
  const pendingSettlements = pendingSettlementsAgg._sum.amount ?? 0;

  // "Chiqarilgan" is all-time total operating expenses — OUT entries that
  // aren't inventory purchases (already counted via costPrice/profit) or
  // sale-cancellation reversals, matching the Chiqim tab's definition.
  const expensesAgg = await prisma.ledgerEntry.aggregate({
    where: {
      storeId: session.storeId, ...branchWhere(scope),
      direction: "OUT",
      OR: [
        { category: null },
        {
          AND: [
            { category: { not: SUPPLIER_PAYMENT_CATEGORY } },
            { category: { not: SALE_CANCEL_CATEGORY } },
            { category: { not: BALANCE_CORRECTION_CATEGORY } },
          ],
        },
      ],
    },
    _sum: { amount: true },
  });
  const expenses = expensesAgg._sum.amount ?? 0;

  const profitAgg = await prisma.sale.aggregate({
    where: {
      storeId: session.storeId, ...branchWhere(scope),
      canceled: false,
      ...(start ? { createdAt: { gte: start } } : {}),
    },
    _sum: { profit: true },
  });
  const profit = profitAgg._sum.profit ?? 0;

  return NextResponse.json({
    entries,
    balances: {
      cash,
      card,
      kassa: cash + card,
      mixed: mixedIn,
      creditOutstanding: creditTotal - creditPaid,
      pendingSettlements,
      totalIn: cashIn + cardIn + mixedIn + customIn,
      totalOut: cashOut + cardOut,
      expenses,
      profit,
    },
    // Who may set the Naqd and Karta balances by hand: an admin working in one branch.
    canCorrect: session.role === "ADMIN" && !!scope.branchId,
  });
}

export async function POST(req: NextRequest) {
  const scope = await getScope();
  if (!scope) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  const { session } = scope;

  // A manual income or expense belongs to the branch's cash book.
  if (!scope.branchId) return NextResponse.json({ error: "Avval filialni tanlang" }, { status: 400 });

  const body = await req.json();
  const amount = Number(body.amount);
  if (!amount || amount <= 0) {
    return NextResponse.json({ error: "Summani kiriting" }, { status: 400 });
  }

  // Taking money out needs an open shift; an income (such as the starting change) may be recorded without one.
  if (body.direction === "OUT") {
    const noShift = await shiftBlock(session, scope.branchId);
    if (noShift) return noShift;
  }

  const branchId = scope.branchId;
  let entry;
  try {
    entry = await prisma.$transaction((tx) =>
      guardTill(tx, session.storeId, branchId, () =>
        tx.ledgerEntry.create({
          data: {
            storeId: session.storeId,
            branchId,
            direction: body.direction === "OUT" ? "OUT" : "IN",
            amount,
            method: body.method === "CARD" ? "CARD" : "CASH",
            category: body.category || null,
            note: body.note || null,
          },
        })
      )
    );
  } catch (error) {
    return tillShortResponse(error);
  }

  return NextResponse.json({ entry }, { status: 201 });
}
