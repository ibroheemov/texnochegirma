import type { Prisma } from "@prisma/client";

// A mixed (Aralash) sale has a single cash book entry with method MIXED, so Naqd and Karta can't be read from the
// entry's method alone: its cash and card shares are on the sale. Every Naqd or Karta balance adds them through
// here. The entry stays in the balance when the sale is cancelled; the refund is written as separate CASH and CARD
// entries.

type EntryScope = { storeId: string; branchId?: string };

/** Cash and card taken in through mixed sales. */
export async function mixedSaleParts(db: Prisma.TransactionClient, scope: EntryScope) {
  const sum = await db.sale.aggregate({
    where: { ledgerEntry: { is: { ...scope, method: "MIXED", direction: "IN" } } },
    _sum: { cashAmount: true, cardAmount: true },
  });
  return { cash: sum._sum.cashAmount ?? 0, card: sum._sum.cardAmount ?? 0 };
}

/** What should be on the card account according to the cash book. */
export async function cardBalance(db: Prisma.TransactionClient, scope: EntryScope) {
  const rows = await db.ledgerEntry.groupBy({
    by: ["direction"],
    where: { ...scope, method: "CARD" },
    _sum: { amount: true },
  });
  const sum = (direction: "IN" | "OUT") => rows.find((row) => row.direction === direction)?._sum.amount ?? 0;
  return sum("IN") - sum("OUT") + (await mixedSaleParts(db, scope)).card;
}
