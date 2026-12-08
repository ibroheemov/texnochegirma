import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { branchCash } from "./cashHandover";
import { formatSom } from "./format";
import { cardBalance } from "./tillBalance";

// The Naqd and Karta balances of a branch (and so Kassa qoldiq, their sum) must never be taken below zero. Every
// action that can lower them runs inside guardTill, which undoes it when it would.

export class TillShortError extends Error {
  constructor(method: "CASH" | "CARD", available: number, needed: number) {
    const name = method === "CASH" ? "Naqd" : "Karta";
    super(
      `Kassada mablag‘ yetarli emas. ${name} qoldiq: ${formatSom(Math.max(0, available))}, kerak: ${formatSom(needed)}. ` +
        "Pul kassadan berilmagan bo‘lsa “Kassadan tashqari”ni tanlang yoki avval kirim kiriting."
    );
  }
}

async function balances(tx: Prisma.TransactionClient, storeId: string, branchId: string) {
  return { CASH: await branchCash(tx, storeId, branchId), CARD: await cardBalance(tx, { storeId, branchId }) };
}

/**
 * Runs `work` in the transaction `tx` and throws TillShortError, which rolls it all back, if it lowered the branch's
 * Naqd or Karta balance below zero. A balance that is already negative may still be raised.
 */
export async function guardTill<T>(
  tx: Prisma.TransactionClient,
  storeId: string,
  branchId: string,
  work: () => Promise<T>
): Promise<T> {
  // One guarded action per branch at a time, so two of them can't both spend the same money.
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${branchId}))`;
  const before = await balances(tx, storeId, branchId);
  const result = await work();
  const after = await balances(tx, storeId, branchId);
  for (const method of ["CASH", "CARD"] as const) {
    if (after[method] < 0 && after[method] < before[method]) {
      throw new TillShortError(method, before[method], before[method] - after[method]);
    }
  }
  return result;
}

/** For a route's catch: the refusal for a short till; any other error is thrown on. */
export function tillShortResponse(error: unknown) {
  if (error instanceof TillShortError) return NextResponse.json({ error: error.message }, { status: 400 });
  throw error;
}
