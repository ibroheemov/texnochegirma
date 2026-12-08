import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { branchCash } from "@/lib/cashHandover";
import { formatSom } from "@/lib/format";
import { getScope } from "@/lib/scope";
import { BALANCE_CORRECTION_CATEGORY } from "@/lib/stats";
import { cardBalance } from "@/lib/tillBalance";

/**
 * Sets the branch's Naqd or Karta balance to the amount actually there. The balance is the sum of the cash book, so
 * the difference is written to it as a dated entry; earlier entries are left as they are. Admins only.
 */
export async function POST(req: NextRequest) {
  const scope = await getScope();
  if (!scope) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  if (scope.session.role !== "ADMIN") return NextResponse.json({ error: "Faqat administrator uchun" }, { status: 403 });
  const { storeId, branchId } = scope;
  if (!branchId) return NextResponse.json({ error: "Avval filialni tanlang" }, { status: 400 });

  const body = await req.json().catch(() => ({}));
  const method = body.method === "CASH" || body.method === "CARD" ? (body.method as "CASH" | "CARD") : null;
  const actual = body.actual === "" || body.actual == null ? NaN : Number(body.actual);
  if (!method) return NextResponse.json({ error: "Naqd yoki kartani tanlang" }, { status: 400 });
  if (!Number.isInteger(actual) || actual < 0 || actual > 2_000_000_000) {
    return NextResponse.json({ error: "Haqiqiy summani kiriting" }, { status: 400 });
  }
  const reason = typeof body.note === "string" ? body.note.trim().slice(0, 200) : "";

  try {
    // Serializable: the difference must be taken from the balance it is added to.
    const difference = await prisma.$transaction(
      async (tx) => {
        const current =
          method === "CASH" ? await branchCash(tx, storeId, branchId) : await cardBalance(tx, { storeId, branchId });
        const diff = actual - current;
        if (diff !== 0) {
          const change = `${formatSom(current)} → ${formatSom(actual)}`;
          await tx.ledgerEntry.create({
            data: {
              storeId,
              branchId,
              direction: diff > 0 ? "IN" : "OUT",
              amount: Math.abs(diff),
              method,
              category: BALANCE_CORRECTION_CATEGORY,
              note: `${BALANCE_CORRECTION_CATEGORY}: ${change}${reason ? ` · ${reason}` : ""}`,
            },
          });
        }
        return diff;
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
    );
    return NextResponse.json({ ok: true, difference });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") {
      return NextResponse.json({ error: "Bir vaqtda boshqa amal bajarildi. Qayta urinib ko‘ring." }, { status: 409 });
    }
    throw error;
  }
}
