import { NextRequest, NextResponse } from "next/server";
import { guardTill, tillShortResponse } from "@/lib/tillGuard";
import { prisma } from "@/lib/prisma";
import { branchWhere, getScope } from "@/lib/scope";
import { BONUS_CATEGORY, SALARY_CATEGORY } from "@/lib/stats";
import { monthLabel, salaryMonth } from "@/lib/salaryMonth";

export async function POST(req: NextRequest) {
  const scope = await getScope();
  if (!scope) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  const { session } = scope;

  const body = await req.json();
  const amount = Math.round(Number(body.amount));
  const method = body.method === "CARD" ? "CARD" : "CASH";
  const kind = body.kind === "BONUS" ? "BONUS" : "SALARY";
  // Sent as which month rather than a date, so the server's calendar decides.
  const forPrevious = body.month === "previous";
  const forMonth = salaryMonth(forPrevious ? "previous" : "current");
  const note: string | null = typeof body.note === "string" && body.note.trim() ? body.note.trim() : null;

  if (!(amount > 0)) return NextResponse.json({ error: "Summani kiriting" }, { status: 400 });
  if (kind === "BONUS" && (!note || note.length < 3)) {
    return NextResponse.json({ error: "Mukofot sababini yozing" }, { status: 400 });
  }

  const employee = await prisma.employee.findFirst({
    where: { id: String(body.employeeId ?? ""), storeId: session.storeId, ...branchWhere(scope) },
  });
  if (!employee) return NextResponse.json({ error: "Xodim topilmadi" }, { status: 404 });
  // Pay comes out of the cash book of the employee's own branch.
  const branchId = employee.branchId ?? scope.branchId ?? scope.mainBranchId;

  let payment;
  try {
    payment = await prisma.$transaction((tx) =>
      guardTill(tx, session.storeId, branchId, async () => {
        const entry = await tx.ledgerEntry.create({
          data: {
            storeId: session.storeId,
            branchId,
            direction: "OUT",
            amount,
            method,
            category: kind === "BONUS" ? BONUS_CATEGORY : SALARY_CATEGORY,
            note: `${kind === "BONUS" ? "Mukofot" : "Oylik"}: ${employee.name}${forPrevious ? ` · ${monthLabel(forMonth)} uchun` : ""}${note ? ` · ${note}` : ""}`,
          },
        });
        return tx.salaryPayment.create({
          data: {
            storeId: session.storeId,
            branchId,
            employeeId: employee.id,
            amount,
            kind,
        forMonth,
            method,
            note,
            ledgerEntryId: entry.id,
          },
        });
      })
    );
  } catch (error) {
    return tillShortResponse(error);
  }

  return NextResponse.json({ payment }, { status: 201 });
}
