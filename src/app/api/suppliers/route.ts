import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { branchWhere, getScope } from "@/lib/scope";
import { withBranchStock } from "@/lib/stock";
import { getUsdRate } from "@/lib/usdRate";
import { parseSupplierInput } from "@/lib/supplierInput";

// What purchases come to in dollars, on the same basis as the debt: dollar ones as bought, so'm ones converted at
// `rate` (which makes the figure an estimate).
function purchasesInUsd(
  receipts: { currency: string; costUsd: number | null; totalCost: number }[],
  rate: number | undefined
) {
  let usd = 0;
  let estimated = false;
  for (const r of receipts) {
    if (r.currency === "usd") usd += r.costUsd ?? 0;
    else if (r.totalCost > 0 && rate) {
      usd += r.totalCost / rate;
      estimated = true;
    }
  }
  return { usd: Math.round(usd * 100) / 100, estimated };
}

export async function GET() {
  const scope = await getScope();
  if (!scope) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  const { session } = scope;

  // Suppliers are shared by the store; purchases, payments and debts are the branch's own (all of them for "all").
  const suppliers = await prisma.supplier.findMany({
    where: { storeId: session.storeId },
    orderBy: { name: "asc" },
    include: { receipts: { where: branchWhere(scope) } },
  });

  // Debt is shown in dollars: dollar purchases natively, so'm purchases converted
  // at the live rate (the store's manual rate if no live source is reachable).
  const rateInfo = await getUsdRate(session.storeId);

  // Current warehouse value of stock ever received from each supplier (stock *
  // costPrice, same basis as Ombor's "Jami tan narx"). A product restocked from
  // more than one supplier would have its whole current stock counted under each
  // — harmless today since no product here has more than one source.
  const productIds = [
    ...new Set(suppliers.flatMap((s) => s.receipts.map((r) => r.productId).filter((id): id is string => !!id))),
  ];
  const products = productIds.length
    ? await withBranchStock(
        await prisma.product.findMany({
          where: { id: { in: productIds } },
          select: { id: true, stock: true, costPrice: true },
        }),
        scope.branchId
      )
    : [];
  const productMap = new Map(products.map((p) => [p.id, p]));

  const rows = suppliers.map((s) => {
    const distinctProducts = new Set(s.receipts.map((r) => r.productId ?? r.productName)).size;
    const totalUnits = s.receipts.reduce((sum, r) => sum + r.qty, 0);
    const totalAmount = s.receipts.reduce((sum, r) => sum + r.totalCost, 0);
    const totalUsd = s.receipts.reduce((sum, r) => sum + (r.currency === "usd" ? (r.costUsd ?? 0) : 0), 0);
    const paid = s.receipts.reduce(
      (sum, r) => sum + (r.paymentMethod === "CREDIT" ? r.paidAmount : r.totalCost),
      0
    );
    const debt = totalAmount - paid;
    let debtUsd = 0;
    let debtUsdEstimated = false;
    for (const r of s.receipts) {
      if (r.paymentMethod !== "CREDIT") continue;
      if (r.currency === "usd") {
        debtUsd += Math.max(0, (r.costUsd ?? 0) - r.paidUsd);
      } else {
        const dueSom = Math.max(0, r.totalCost - r.paidAmount);
        if (dueSom > 0 && rateInfo) {
          debtUsd += dueSom / rateInfo.rate;
          debtUsdEstimated = true;
        }
      }
    }
    debtUsd = Math.round(debtUsd * 100) / 100;
    const cashReceipts = s.receipts.filter((r) => r.paymentMethod === "CASH");
    const cardReceipts = s.receipts.filter((r) => r.paymentMethod === "CARD");
    const cash = cashReceipts.reduce((sum, r) => sum + r.totalCost, 0);
    const card = cardReceipts.reduce((sum, r) => sum + r.totalCost, 0);
    const cashInUsd = purchasesInUsd(cashReceipts, rateInfo?.rate);
    const cardInUsd = purchasesInUsd(cardReceipts, rateInfo?.rate);
    const supplierProductIds = new Set(s.receipts.map((r) => r.productId).filter((id): id is string => !!id));
    const stockValue = [...supplierProductIds].reduce((sum, id) => {
      const p = productMap.get(id);
      return sum + (p ? p.stock * p.costPrice : 0);
    }, 0);
    return {
      id: s.id,
      name: s.name,
      phone: s.phone,
      markupPercent: s.markupPercent,
      distinctProducts,
      totalUnits,
      totalAmount,
      totalUsd,
      cash,
      card,
      cashUsd: cashInUsd.usd,
      cardUsd: cardInUsd.usd,
      cashUsdEstimated: cashInUsd.estimated,
      cardUsdEstimated: cardInUsd.estimated,
      debt,
      debtUsd,
      debtUsdEstimated,
      receiptsCount: s.receipts.length,
      stockValue,
    };
  });

  return NextResponse.json({ suppliers: rows });
}

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });

  const body = await req.json();
  if (!body.name) return NextResponse.json({ error: "Nomini kiriting" }, { status: 400 });
  const parsed = parseSupplierInput(body);
  if ("error" in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const { documents, ...rest } = parsed.data;

  const supplier = await prisma.supplier.create({
    data: { ...rest, name: rest.name!, storeId: session.storeId, ...(documents ? { documents } : {}) },
    select: { id: true, name: true },
  });

  return NextResponse.json({ supplier }, { status: 201 });
}
