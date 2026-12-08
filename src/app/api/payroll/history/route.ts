import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { branchWhere, getScope } from "@/lib/scope";

/** Every salary and bonus payment to one employee, newest first. */
export async function GET(req: NextRequest) {
  const scope = await getScope();
  if (!scope) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  const { session } = scope;

  const employee = await prisma.employee.findFirst({
    where: { id: req.nextUrl.searchParams.get("employeeId") ?? "", storeId: session.storeId, ...branchWhere(scope) },
    select: { id: true },
  });
  if (!employee) return NextResponse.json({ error: "Xodim topilmadi" }, { status: 404 });

  const payments = await prisma.salaryPayment.findMany({
    where: { storeId: session.storeId, employeeId: employee.id },
    orderBy: { createdAt: "desc" },
    select: { id: true, amount: true, kind: true, method: true, note: true, createdAt: true, forMonth: true },
  });

  return NextResponse.json({ payments });
}
