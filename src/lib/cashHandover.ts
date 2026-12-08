import { Prisma } from "@prisma/client";
import { prisma } from "./prisma";
import { mixedSaleParts } from "./tillBalance";

// Records that change a branch's cash outside sales and expenses. Two kinds:
// - REMOVAL: cash is taken out; the balance drops by `cashAmount` once an admin approves.
// - SHIFT: a shortage or surplus found when a shift was opened or closed (lib/shift.ts). The cash stays; the
//   `difference` changes the balance once an admin approves it.

export type HandoverResult<T> = { ok: true; handover: T } | { ok: false; status: number; error: string };

const PENDING_EXISTS = "Bu filialda tasdiqlanmagan topshirish bor. Avval uni tasdiqlang yoki rad eting.";
const BUSY = "Bir vaqtda boshqa amal bajarildi. Qayta urinib ko‘ring.";
const SERIALIZABLE = { isolationLevel: Prisma.TransactionIsolationLevel.Serializable };

const fail = (status: number, error: string) => ({ ok: false as const, status, error });

/** Cash that should be in the branch's drawer now. */
export async function branchCash(db: Prisma.TransactionClient, storeId: string, branchId: string) {
  const where = { storeId, branchId };
  const cashIn = await db.ledgerEntry.aggregate({
    where: { ...where, method: "CASH", direction: "IN" },
    _sum: { amount: true },
  });
  const cashOut = await db.ledgerEntry.aggregate({
    where: { ...where, method: "CASH", direction: "OUT" },
    _sum: { amount: true },
  });
  const handed = await db.cashHandover.aggregate({
    where: { ...where, status: "APPROVED" },
    _sum: { cashAmount: true, difference: true },
  });
  const mixed = await mixedSaleParts(db, where);
  return (
    (cashIn._sum.amount ?? 0) +
    mixed.cash -
    (cashOut._sum.amount ?? 0) -
    (handed._sum.cashAmount ?? 0) +
    (handed._sum.difference ?? 0)
  );
}

/**
 * Cash physically expected in the drawer: the book balance, with undecided records taken as already happened
 * (a requested removal has left the drawer; a counted shortage or surplus is really there).
 */
export async function expectedDrawer(db: Prisma.TransactionClient, storeId: string, branchId: string) {
  const book = await branchCash(db, storeId, branchId);
  const pending = await db.cashHandover.aggregate({
    where: { storeId, branchId, status: "PENDING" },
    _sum: { cashAmount: true, difference: true },
  });
  return book - (pending._sum.cashAmount ?? 0) + (pending._sum.difference ?? 0);
}

/** A concurrent request that touched the same rows makes a serializable transaction fail with P2034. */
export async function serializable<T>(
  work: (tx: Prisma.TransactionClient) => Promise<HandoverResult<T>>,
): Promise<HandoverResult<T>> {
  try {
    return await prisma.$transaction(work, SERIALIZABLE);
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") return fail(409, BUSY);
    throw error;
  }
}

export const wholeSom = (value: unknown) => {
  const n = typeof value === "number" || (typeof value === "string" && value.trim() !== "") ? Number(value) : NaN;
  return Number.isInteger(n) && n >= 0 && n <= 2_000_000_000 ? n : null;
};

/** Takes cash out of the till (REMOVAL). Shift counts are made through lib/shift.ts. */
export async function createCashHandover(storeId: string, branchId: string, body: Record<string, unknown>) {
  const handedOverBy = String(body.handedOverBy ?? "").trim();
  const receivedBy = String(body.receivedBy ?? "").trim();
  if (!handedOverBy || !receivedBy) return fail(400, "Topshiruvchi va qabul qiluvchini kiriting");
  if (body.kind === "SHIFT") return fail(400, "Smena Kassa sahifasida topshiriladi");

  const cashAmount = wholeSom(body.cashAmount) ?? 0;
  // The Old design's handover also records card and nasiya figures; they never change the cash balance.
  const cardAmount = wholeSom(body.cardAmount) ?? 0;
  const creditAmount = wholeSom(body.creditAmount) ?? 0;
  if (cashAmount <= 0) return fail(400, "Summani kiriting");

  return serializable(async (tx) => {
    // One undecided removal per branch, so the same cash can't be taken out twice.
    const pending = await tx.cashHandover.findFirst({
      where: { storeId, branchId, kind: "REMOVAL", status: "PENDING" },
      select: { id: true },
    });
    if (pending) return fail(409, PENDING_EXISTS);
    if (cashAmount > (await expectedDrawer(tx, storeId, branchId))) return fail(400, "Kassada buncha naqd pul yo‘q");

    const handover = await tx.cashHandover.create({
      data: {
        storeId,
        branchId,
        handedOverBy,
        receivedBy,
        note: String(body.note ?? "").trim() || null,
        kind: "REMOVAL",
        cashAmount,
        cardAmount,
        creditAmount,
        totalAmount: cashAmount + cardAmount + creditAmount,
      },
    });
    return { ok: true as const, handover };
  });
}

/** `where` identifies the handover within the caller's store (and branch, when one is picked). */
export async function decideCashHandover(
  where: { id: string; storeId: string; branchId?: string },
  status: "APPROVED" | "REJECTED",
) {
  return serializable(async (tx) => {
    const handover = await tx.cashHandover.findFirst({ where });
    if (!handover) return fail(404, "Topilmadi");
    if (handover.status !== "PENDING") return fail(409, "Bu topshirish bo‘yicha qaror allaqachon qabul qilingan");
    // Cash may have been spent since the removal was requested.
    // (expectedDrawer already subtracts this pending removal.)
    if (
      status === "APPROVED" &&
      handover.kind === "REMOVAL" &&
      (await expectedDrawer(tx, handover.storeId, handover.branchId)) < 0
    ) {
      return fail(409, "Kassada buncha naqd pul qolmagan. Topshirishni rad eting.");
    }
    if (
      status === "APPROVED" &&
      handover.difference < 0 &&
      (await branchCash(tx, handover.storeId, handover.branchId)) + handover.difference < 0
    ) {
      return fail(409, "Kassada buncha naqd pul qolmagan. Yozuvni rad eting.");
    }
    const updated = await tx.cashHandover.update({
      where: { id: handover.id },
      data: { status, decidedAt: new Date() },
    });
    return { ok: true as const, handover: updated };
  });
}
