import { prisma } from "./prisma";
import { BALANCE_CORRECTION_CATEGORY, SALE_CANCEL_CATEGORY, SUPPLIER_PAYMENT_CATEGORY } from "./stats";
import { mixedSaleParts } from "./tillBalance";

// Filiallar hisoboti: each branch's figures side by side, plus the store total. Every record belongs to exactly one
// branch, so the total is the sum of the rows and nothing is counted twice. Stock transfers move goods between
// branches without being sales, so they don't show up as sales or expenses here.

export type BranchReportRow = {
  id: string;
  name: string;
  isMain: boolean;
  /** Sales in the period (canceled ones excluded), same as Sotuvlar. */
  sales: number;
  profit: number;
  receipts: number;
  /** Operating expenses in the period: outgoing cash book entries except goods purchases and sale refunds (Moliya's "Chiqim"). */
  expenses: number;
  /** Current cash + card balance, as Moliya's Kassa shows it. */
  cashBalance: number;
  /** Current stock at cost and at selling price. */
  stockCost: number;
  stockValue: number;
  /** Still owed to suppliers for this branch's purchases on credit. */
  supplierDebt: number;
  employees: number;
  /** Online orders not delivered, canceled or failed yet. */
  openOrders: number;
};

export type BranchReport = { rows: BranchReportRow[]; total: Omit<BranchReportRow, "id" | "name" | "isMain"> };

const sumOf = (rows: Map<string, number>, id: string) => rows.get(id) ?? 0;

export async function getBranchReport(storeId: string, start: Date, end: Date): Promise<BranchReport> {
  const period = { gte: start, lte: end };
  const [branches, sales, expenses, ledger, handovers, stock, receipts, employees, orders] = await Promise.all([
    prisma.branch.findMany({
      where: { storeId },
      select: { id: true, name: true, isMain: true },
      orderBy: [{ isMain: "desc" }, { name: "asc" }],
    }),
    prisma.sale.groupBy({
      by: ["branchId"],
      where: { storeId, canceled: false, createdAt: period },
      _sum: { total: true, profit: true },
      _count: { _all: true },
    }),
    prisma.ledgerEntry.groupBy({
      by: ["branchId"],
      where: {
        storeId,
        direction: "OUT",
        createdAt: period,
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
    }),
    // Balances are all-time, like Moliya's "Naqd qoldiq" and "Karta qoldiq".
    prisma.ledgerEntry.groupBy({
      by: ["branchId", "method", "direction"],
      where: { storeId, method: { in: ["CASH", "CARD"] } },
      _sum: { amount: true },
    }),
    prisma.cashHandover.groupBy({
      by: ["branchId"],
      where: { storeId, status: "APPROVED" },
      _sum: { cashAmount: true, difference: true },
    }),
    prisma.$queryRaw<{ branchId: string; cost: bigint | null; value: bigint | null }[]>`
      SELECT bs."branchId", SUM(bs."qty"::bigint * p."costPrice") AS cost, SUM(bs."qty"::bigint * p."price") AS value
      FROM "BranchStock" bs JOIN "Product" p ON p."id" = bs."productId"
      WHERE p."storeId" = ${storeId} AND bs."qty" > 0
      GROUP BY bs."branchId"`,
    prisma.goodsReceipt.groupBy({
      by: ["branchId"],
      where: { storeId, paymentMethod: "CREDIT" },
      _sum: { totalCost: true, paidAmount: true },
    }),
    prisma.employee.groupBy({ by: ["branchId"], where: { storeId, active: true }, _count: { _all: true } }),
    prisma.onlineOrder.groupBy({
      by: ["branchId"],
      where: { storeId, status: { in: ["PENDING", "CONFIRMED", "OUT_FOR_DELIVERY"] } },
      _count: { _all: true },
    }),
  ]);

  const salesBy = new Map(sales.map((s) => [s.branchId, s]));
  const expensesBy = new Map(expenses.map((e) => [e.branchId, e._sum.amount ?? 0]));
  const cashBy = new Map<string, number>();
  for (const entry of ledger) {
    const sign = entry.direction === "IN" ? 1 : -1;
    cashBy.set(entry.branchId, (cashBy.get(entry.branchId) ?? 0) + sign * (entry._sum.amount ?? 0));
  }
  for (const h of handovers) {
    cashBy.set(h.branchId, (cashBy.get(h.branchId) ?? 0) - (h._sum.cashAmount ?? 0) + (h._sum.difference ?? 0));
  }
  for (const branch of branches) {
    const mixed = await mixedSaleParts(prisma, { storeId, branchId: branch.id });
    cashBy.set(branch.id, (cashBy.get(branch.id) ?? 0) + mixed.cash + mixed.card);
  }
  const stockBy = new Map(stock.map((s) => [s.branchId, { cost: Number(s.cost ?? 0), value: Number(s.value ?? 0) }]));
  const debtBy = new Map(receipts.map((r) => [r.branchId, (r._sum.totalCost ?? 0) - (r._sum.paidAmount ?? 0)]));
  const employeesBy = new Map(employees.filter((e) => e.branchId).map((e) => [e.branchId!, e._count._all]));
  const ordersBy = new Map(orders.map((o) => [o.branchId, o._count._all]));

  const rows: BranchReportRow[] = branches.map((branch) => {
    const s = salesBy.get(branch.id);
    return {
      ...branch,
      sales: s?._sum.total ?? 0,
      profit: s?._sum.profit ?? 0,
      receipts: s?._count._all ?? 0,
      expenses: sumOf(expensesBy, branch.id),
      cashBalance: sumOf(cashBy, branch.id),
      stockCost: stockBy.get(branch.id)?.cost ?? 0,
      stockValue: stockBy.get(branch.id)?.value ?? 0,
      supplierDebt: sumOf(debtBy, branch.id),
      employees: sumOf(employeesBy, branch.id),
      openOrders: sumOf(ordersBy, branch.id),
    };
  });

  const keys = ["sales", "profit", "receipts", "expenses", "cashBalance", "stockCost", "stockValue", "supplierDebt", "employees", "openOrders"] as const;
  const total = Object.fromEntries(keys.map((key) => [key, rows.reduce((sum, row) => sum + row[key], 0)])) as BranchReport["total"];
  return { rows, total };
}
