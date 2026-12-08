import { NextResponse } from "next/server";
import type { Prisma, Shift } from "@prisma/client";
import { prisma } from "./prisma";
import type { SessionPayload } from "./auth";
import { expectedDrawer, serializable, wholeSom } from "./cashHandover";

// Cashier shifts. A shift is opened by counting the drawer and closed by counting it again. One open shift per
// branch. A count that differs from the expected cash creates a pending SHIFT record for an admin to approve.

const fail = (status: number, error: string) => ({ ok: false as const, status, error });

export async function shiftRequired(storeId: string) {
  // There is no screen for opening a shift any more, so requiring one would block selling for good, whatever the
  // store had switched on.
  void storeId;
  return false;
}

export function findOpenShift(db: Prisma.TransactionClient, storeId: string, branchId: string) {
  return db.shift.findFirst({ where: { storeId, branchId, status: "OPEN" }, orderBy: { openedAt: "desc" } });
}

/** An employee works only in a shift they opened; admins and store users may work in any open shift of the branch. */
export function canUseShift(session: SessionPayload, shift: Pick<Shift, "openedById">) {
  return session.role !== "EMPLOYEE" || shift.openedById === session.userId;
}

/**
 * Guard for actions that move money (sales, payments, refunds, cash expenses): the refusal to return when the
 * store requires a shift and there is no usable one in the branch, else null.
 */
export async function shiftBlock(session: SessionPayload, branchId: string | null) {
  if (!(await shiftRequired(session.storeId))) return null;
  if (!branchId) return NextResponse.json({ error: "Avval filialni tanlang" }, { status: 400 });
  const shift = await findOpenShift(prisma, session.storeId, branchId);
  if (!shift) return NextResponse.json({ error: "Avval Kassada smena oching" }, { status: 409 });
  if (!canUseShift(session, shift)) {
    return NextResponse.json(
      { error: `Smena ${shift.openedByName} nomida ochiq. Avval u smenani yopsin.` },
      { status: 409 },
    );
  }
  return null;
}

export async function sessionName(session: SessionPayload) {
  const person =
    session.role === "EMPLOYEE"
      ? await prisma.employee.findFirst({
          where: { id: session.employeeId, storeId: session.storeId },
          select: { name: true },
        })
      : await prisma.user.findFirst({
          where: { id: session.userId, storeId: session.storeId },
          select: { name: true },
        });
  return person?.name ?? "Noma’lum";
}

export async function openShift(session: SessionPayload, branchId: string, body: Record<string, unknown>) {
  const counted = wholeSom(body.countedCash);
  if (counted === null) return fail(400, "Sanalgan naqd pulni kiriting");
  const storeId = session.storeId;
  const name = await sessionName(session);

  return serializable(async (tx) => {
    const open = await findOpenShift(tx, storeId, branchId);
    if (open) return fail(409, `Bu filialda ${open.openedByName} ochgan smena bor`);

    const expected = await expectedDrawer(tx, storeId, branchId);
    const previous = await tx.shift.findFirst({ where: { storeId, branchId }, orderBy: { openedAt: "desc" } });
    const shift = await tx.shift.create({
      data: {
        storeId,
        branchId,
        openedById: session.userId,
        openedByName: name,
        openingExpected: expected,
        openingCounted: counted,
      },
    });
    const difference = counted - expected;
    if (difference !== 0) {
      await tx.cashHandover.create({
        data: differenceRecord(shift, {
          from: previous?.closedByName ?? "Boshlang‘ich qoldiq",
          to: name,
          expected,
          counted,
          note: "Smena ochilishi",
        }),
      });
    }
    return { ok: true as const, handover: { shift, difference } };
  });
}

/** Closes with a count; `force` (admin only) closes a forgotten shift without one. */
export async function closeShift(
  session: SessionPayload,
  branchId: string | null,
  shiftId: string,
  body: Record<string, unknown>,
) {
  const force = body.force === true;
  if (force && session.role !== "ADMIN") return fail(403, "Smenani majburan faqat administrator yopadi");
  const counted = wholeSom(body.countedCash);
  if (!force && counted === null) return fail(400, "Sanalgan naqd pulni kiriting");
  const storeId = session.storeId;
  const name = await sessionName(session);

  return serializable(async (tx) => {
    const shift = await tx.shift.findFirst({ where: { id: shiftId, storeId, ...(branchId ? { branchId } : {}) } });
    if (!shift) return fail(404, "Smena topilmadi");
    if (shift.status !== "OPEN") return fail(409, "Bu smena allaqachon yopilgan");
    if (session.role !== "ADMIN" && shift.openedById !== session.userId) {
      return fail(403, "Smenani uni ochgan kassir yoki administrator yopadi");
    }

    const expected = await expectedDrawer(tx, storeId, shift.branchId);
    const difference = force ? 0 : counted! - expected;
    const closed = await tx.shift.update({
      where: { id: shift.id },
      data: {
        status: "CLOSED",
        closedAt: new Date(),
        closedByName: name,
        closingExpected: expected,
        closingCounted: force ? null : counted,
        forceClosed: force,
        note: String(body.note ?? "").trim() || null,
      },
    });
    if (difference !== 0) {
      await tx.cashHandover.create({
        data: differenceRecord(shift, {
          from: shift.openedByName,
          to: name,
          expected,
          counted: counted!,
          note: "Smena yopilishi",
        }),
      });
    }
    return { ok: true as const, handover: { shift: closed, difference } };
  });
}

function differenceRecord(
  shift: Shift,
  d: { from: string; to: string; expected: number; counted: number; note: string },
): Prisma.CashHandoverUncheckedCreateInput {
  return {
    storeId: shift.storeId,
    branchId: shift.branchId,
    shiftId: shift.id,
    kind: "SHIFT",
    handedOverBy: d.from,
    receivedBy: d.to,
    note: d.note,
    expectedCash: d.expected,
    countedCash: d.counted,
    difference: d.counted - d.expected,
    totalAmount: d.counted,
  };
}

/** What passed through the cash book and sales while the shift ran (one shift per branch, so the window is exact). */
export async function shiftTotals(shift: Shift) {
  const window = { gte: shift.openedAt, ...(shift.closedAt ? { lte: shift.closedAt } : {}) };
  const where = { storeId: shift.storeId, branchId: shift.branchId, createdAt: window };
  const [sales, ledger] = await Promise.all([
    prisma.sale.aggregate({ where: { ...where, canceled: false }, _count: { _all: true }, _sum: { total: true } }),
    prisma.ledgerEntry.groupBy({ by: ["method", "direction"], where, _sum: { amount: true } }),
  ]);
  const sum = (method: string, direction: string) =>
    ledger.find((row) => row.method === method && row.direction === direction)?._sum.amount ?? 0;
  return {
    sales: sales._count._all,
    salesTotal: sales._sum.total ?? 0,
    cashIn: sum("CASH", "IN"),
    cashOut: sum("CASH", "OUT"),
    cardIn: sum("CARD", "IN"),
  };
}
