import { NextRequest, NextResponse } from "next/server";
import { guardTill, tillShortResponse } from "@/lib/tillGuard";
import { prisma } from "@/lib/prisma";
import { getScope } from "@/lib/scope";
import { SUPPLIER_PAYMENT_CATEGORY } from "@/lib/stats";

export async function POST(req: NextRequest, ctx: RouteContext<"/api/suppliers/[id]/pay">) {
  const scope = await getScope();
  if (!scope) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  const { session } = scope;
  const { id } = await ctx.params;
  // The money leaves the branch's cash book and pays off that branch's purchases.
  const branchId = scope.branchId;
  if (!branchId) return NextResponse.json({ error: "To‘lov uchun avval filialni tanlang" }, { status: 400 });

  const supplier = await prisma.supplier.findFirst({ where: { id, storeId: session.storeId } });
  if (!supplier) return NextResponse.json({ error: "Topilmadi" }, { status: 404 });

  const body = await req.json();
  const method = body.method === "CARD" ? "CARD" : "CASH";
  const payCurrency = body.currency === "usd" ? "usd" : "som";
  // Money that never was in the till pays the debt without a cash book entry.
  const outsideTill = body.outsideTill === true;
  let amount = Math.max(0, Number(body.amount) || 0);
  if (amount <= 0) return NextResponse.json({ error: "Summani kiriting" }, { status: 400 });

  // Optional: pay only the given receipts (a single product row's debt).
  const receiptIds: string[] = Array.isArray(body.receiptIds)
    ? body.receiptIds.filter((x: unknown): x is string => typeof x === "string")
    : [];
  const unpaidReceipts = await prisma.goodsReceipt.findMany({
    where: {
      storeId: session.storeId,
      branchId,
      supplierId: id,
      paymentMethod: "CREDIT",
      ...(receiptIds.length ? { id: { in: receiptIds } } : {}),
    },
    orderBy: { createdAt: "asc" },
  });

  if (payCurrency === "usd") {
    const payable = unpaidReceipts.filter((r) => r.currency === "usd" && (r.costUsd ?? 0) - r.paidUsd > 0);
    const totalDebtUsd = payable.reduce((sum, r) => sum + ((r.costUsd ?? 0) - r.paidUsd), 0);
    if (amount > totalDebtUsd) amount = totalDebtUsd;
    if (amount <= 0) return NextResponse.json({ error: "Dollar qarzi mavjud emas" }, { status: 400 });

    let somEquivalent;
    try {
      somEquivalent = await prisma.$transaction((tx) =>
        guardTill(tx, session.storeId, branchId, async () => {
          let remainingUsd = amount;
          let somTotal = 0;
          const allocations: { receiptId: string; amount: number }[] = [];
          for (const r of payable) {
            if (remainingUsd <= 0) break;
            const dueUsd = (r.costUsd ?? 0) - r.paidUsd;
            const payUsd = Math.min(dueUsd, remainingUsd);
            const rate = r.usdRate ?? 0;
            const paySom = Math.round(payUsd * rate);
            await tx.goodsReceipt.update({
              where: { id: r.id },
              data: { paidUsd: { increment: payUsd }, paidAmount: { increment: paySom } },
            });
            allocations.push({ receiptId: r.id, amount: paySom });
            somTotal += paySom;
            remainingUsd -= payUsd;
          }

          const note = `Ta'minotchiga to'lov: ${supplier.name} ($${amount.toFixed(2)})`;
          if (!outsideTill) {
            await tx.ledgerEntry.create({
              data: {
                storeId: session.storeId,
                branchId,
                direction: "OUT",
                amount: somTotal,
                method,
                category: SUPPLIER_PAYMENT_CATEGORY,
                note,
              },
            });
          }
          await tx.supplierPayment.create({
            data: {
              storeId: session.storeId,
              branchId,
              supplierId: id,
              amount: somTotal,
              method,
              outsideTill,
              paidUsd: amount,
              note,
              receipts: { create: allocations },
            },
          });

          return somTotal;
        })
      );
    } catch (error) {
      return tillShortResponse(error);
    }

    return NextResponse.json({ ok: true, somEquivalent });
  }

  const payable = unpaidReceipts.filter((r) => r.currency !== "usd" && r.totalCost - r.paidAmount > 0);
  const totalDebt = payable.reduce((sum, r) => sum + (r.totalCost - r.paidAmount), 0);
  if (amount > totalDebt) amount = totalDebt;
  if (amount <= 0) return NextResponse.json({ error: "Qarz mavjud emas" }, { status: 400 });

  const paidUsdAmount = Number(body.paidUsdAmount) > 0 ? Number(body.paidUsdAmount) : null;
  const paidUsdRate = Number(body.paidUsdRate) > 0 ? Number(body.paidUsdRate) : null;
  const note =
    paidUsdAmount && paidUsdRate
      ? `Ta'minotchiga to'lov: ${supplier.name} ($${paidUsdAmount.toFixed(2)} x ${paidUsdRate})`
      : `Ta'minotchiga to'lov: ${supplier.name}`;

  try {
    await prisma.$transaction((tx) =>
      guardTill(tx, session.storeId, branchId, async () => {
        let remaining = amount;
        const allocations: { receiptId: string; amount: number }[] = [];
        for (const r of payable) {
          if (remaining <= 0) break;
          const due = r.totalCost - r.paidAmount;
          const pay = Math.min(due, remaining);
          await tx.goodsReceipt.update({ where: { id: r.id }, data: { paidAmount: { increment: pay } } });
          allocations.push({ receiptId: r.id, amount: pay });
          remaining -= pay;
        }

        if (!outsideTill) {
          await tx.ledgerEntry.create({
            data: {
              storeId: session.storeId,
              branchId,
              direction: "OUT",
              amount,
              method,
              category: SUPPLIER_PAYMENT_CATEGORY,
              note,
            },
          });
        }
        await tx.supplierPayment.create({
          data: {
            storeId: session.storeId,
            branchId,
            supplierId: id,
            amount,
            method,
            outsideTill,
            note,
            receipts: { create: allocations },
          },
        });
      })
    );
  } catch (error) {
    return tillShortResponse(error);
  }

  return NextResponse.json({ ok: true });
}
