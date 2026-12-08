import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { branchWhere, getScope } from "@/lib/scope";
import { moliyaPeriodStart, startOfDay } from "@/lib/stats";
import { autoCloseOpenShifts, workDayOver } from "@/lib/attendance";
import { isoWeekday } from "@/lib/workDays";
import { monthlyPay } from "@/lib/monthlyPay";
import { salaryMonth } from "@/lib/salaryMonth";

function parseTimeToMinutes(value: string): number | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value);
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

// How much of the scheduled shift an attendance record actually covers, as a
// fraction in [0, 1]. Missing clock-out data or no configured schedule means
// there's nothing to compare against, so it counts as a full day — this only
// docks pay when we can actually see the employee arrived late or left early.
function shiftFraction(
  checkIn: Date | null,
  checkOut: Date | null,
  startTime: string | null,
  endTime: string | null
): number {
  if (!startTime || !endTime || !checkIn || !checkOut) return 1;
  const schedStart = parseTimeToMinutes(startTime);
  const schedEnd = parseTimeToMinutes(endTime);
  if (schedStart == null || schedEnd == null || schedEnd <= schedStart) return 1;

  const inMin = checkIn.getHours() * 60 + checkIn.getMinutes();
  const outMin = checkOut.getHours() * 60 + checkOut.getMinutes();
  const overlap = Math.max(0, Math.min(outMin, schedEnd) - Math.max(inMin, schedStart));
  const scheduled = schedEnd - schedStart;
  return Math.min(1, overlap / scheduled);
}

export async function GET(req: NextRequest) {
  const scope = await getScope();
  if (!scope) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  const { session } = scope;

  await autoCloseOpenShifts(session.storeId);

  const { searchParams } = new URL(req.url);
  const period = searchParams.get("period") ?? "month";
  const employeeId = searchParams.get("employeeId") ?? undefined;
  const today = startOfDay(new Date());
  // "Oy" is the calendar month, so that a monthly salary builds up to the full amount over it.
  const previous = period === "prev";
  const periodStart =
    period === "month" || previous
      ? new Date(today.getFullYear(), today.getMonth() - (previous ? 1 : 0), 1)
      : startOfDay(moliyaPeriodStart(period) ?? new Date());
  // The last day the period covers: today, or the end of last month.
  const lastDay = previous ? new Date(today.getFullYear(), today.getMonth(), 0) : today;
  const nextDay = new Date(lastDay.getFullYear(), lastDay.getMonth(), lastDay.getDate() + 1);
  // A month counts the payments made for it, whenever they were made; a day or week, those made during it.
  const paidWhere =
    period === "month" || previous
      ? { forMonth: salaryMonth(previous ? "previous" : "current") }
      : { createdAt: { gte: periodStart } };

  const employees = await prisma.employee.findMany({
    where: { storeId: session.storeId, ...branchWhere(scope), ...(employeeId ? { id: employeeId } : {}) },
    orderBy: { name: "asc" },
    include: {
      attendance: {
        where: { date: { gte: periodStart, lt: nextDay }, status: { in: ["PRESENT", "LATE"] } },
      },
    },
  });

  // Salary and bonuses already paid out inside the selected period. Bonuses are extra pay on top of the
  // earned salary, so they never reduce "remaining".
  const paidAgg = await prisma.salaryPayment.groupBy({
    by: ["employeeId", "kind"],
    where: {
      storeId: session.storeId,
      employeeId: { in: employees.map((e) => e.id) },
      ...paidWhere,
    },
    _sum: { amount: true },
  });
  // Employees the admin has already marked absent today: for them today counts at once.
  const markedAbsentToday = new Set(
    (
      await prisma.attendance.findMany({
        where: { employeeId: { in: employees.map((e) => e.id) }, date: { gte: today }, status: "ABSENT" },
        select: { employeeId: true },
      })
    ).map((a) => a.employeeId)
  );

  const paidMap = new Map<string, number>();
  const bonusMap = new Map<string, number>();
  for (const a of paidAgg) {
    (a.kind === "BONUS" ? bonusMap : paidMap).set(a.employeeId, a._sum.amount ?? 0);
  }

  // Sales rung up by each employee in the period (canceled sales excluded) — shown as performance context
  // when deciding a bonus.
  const salesAgg = await prisma.sale.groupBy({
    by: ["soldById"],
    where: {
      storeId: session.storeId,
      soldById: { in: employees.map((e) => e.id) },
      canceled: false,
      createdAt: { gte: periodStart, lt: nextDay },
    },
    _count: { _all: true },
    _sum: { total: true, profit: true },
  });
  const salesMap = new Map(salesAgg.map((a) => [a.soldById, a]));

  const rows = employees.map((e) => {
    const rangeStart = startOfDay(e.createdAt) > periodStart ? startOfDay(e.createdAt) : periodStart;
    const elapsedDays = Math.max(0, Math.round((lastDay.getTime() - rangeStart.getTime()) / 86400000) + 1);
    const presentDays = Math.min(e.attendance.length, elapsedDays);
    // An absence is a missed WORKING day: days off (per the employee's workDays) are never counted against them,
    // and attendance on a day off does not cover a missed working day.
    let workDaysElapsed = 0;
    for (let i = 0; i < elapsedDays; i++) {
      const day = new Date(rangeStart);
      day.setDate(day.getDate() + i);
      if (e.workDays.includes(isoWeekday(day))) workDaysElapsed += 1;
    }
    const presentOnWorkDays = e.attendance.filter((att) => e.workDays.includes(isoWeekday(att.date))).length;
    // Not having arrived yet is no absence while today's work day is still running.
    const todayPending =
      !previous &&
      elapsedDays > 0 &&
      e.workDays.includes(isoWeekday(today)) &&
      !e.attendance.some((att) => att.date >= today) &&
      !markedAbsentToday.has(e.id) &&
      !workDayOver(today, e.workStartTime, e.workEndTime);
    const absentDays = Math.max(0, workDaysElapsed - presentOnWorkDays - (todayPending ? 1 : 0));
    // Today isn't earned until the leaving time is in (marked, or filled in at the scheduled end): until then it is
    // neither a worked day nor an absence. Hourly pay already works this way.
    const inProgress = e.attendance.some((att) => att.date >= today && att.checkIn && !att.checkOut);
    const workedDays = Math.max(0, presentDays - (inProgress ? 1 : 0));

    let pay: number;
    let deduction = 0;
    let partialDays = 0;
    let partialDeduction = 0;
    let totalHours: number | undefined;

    if (e.salaryType === "HOURLY") {
      // Hourly pay already reflects exactly how long each shift was, so there's
      // no separate day-based deduction to compute — absent days simply don't
      // contribute hours.
      totalHours = e.attendance.reduce((sum, att) => {
        if (!att.checkIn || !att.checkOut) return sum;
        const hours = (att.checkOut.getTime() - att.checkIn.getTime()) / 3_600_000;
        return sum + Math.max(0, hours);
      }, 0);
      pay = Math.round(e.salary * totalHours);
    } else if (e.salaryType === "MONTHLY") {
      const byDate = new Map(e.attendance.map((att) => [startOfDay(att.date).getTime(), att]));
      ({ pay, deduction, partialDeduction, partialDays } = monthlyPay(e.salary, e.workDays, rangeStart, elapsedDays, (date) => {
        const att = byDate.get(date.getTime());
        const isToday = date.getTime() === today.getTime();
        if (!att) return isToday && todayPending ? "pending" : "absent";
        if (isToday && inProgress) return "pending";
        return {
          worked: e.deductLateEarly ? shiftFraction(att.checkIn, att.checkOut, e.workStartTime, e.workEndTime) : 1,
        };
      }));
    } else {
      const dailyRate = e.salary;
      deduction = absentDays * dailyRate;
      for (const att of e.attendance) {
        // Only employees with the late/early switch on are docked (it also needs a configured schedule).
        const fraction = e.deductLateEarly
          ? shiftFraction(att.checkIn, att.checkOut, e.workStartTime, e.workEndTime)
          : 1;
        if (fraction < 1) {
          partialDays += 1;
          partialDeduction += Math.round(dailyRate * (1 - fraction));
        }
      }
      pay = dailyRate * workedDays - partialDeduction;
    }

    const paid = paidMap.get(e.id) ?? 0;
    return {
      id: e.id,
      name: e.name,
      salaryType: e.salaryType,
      salary: e.salary,
      presentDays: workedDays,
      inProgress,
      absentDays,
      deduction,
      partialDays,
      partialDeduction,
      pay,
      paid,
      remaining: Math.max(0, pay - paid),
      bonus: bonusMap.get(e.id) ?? 0,
      salesCount: salesMap.get(e.id)?._count._all ?? 0,
      salesTotal: salesMap.get(e.id)?._sum.total ?? 0,
      salesProfit: salesMap.get(e.id)?._sum.profit ?? 0,
      ...(totalHours != null ? { totalHours: Math.round(totalHours * 100) / 100 } : {}),
    };
  });

  const totals = {
    employeeCount: rows.length,
    totalAbsentDays: rows.reduce((sum, r) => sum + r.absentDays, 0),
    totalPartialDeduction: rows.reduce((sum, r) => sum + r.partialDeduction, 0),
    totalPay: rows.reduce((sum, r) => sum + r.pay, 0),
    totalPaid: rows.reduce((sum, r) => sum + r.paid, 0),
    totalBonus: rows.reduce((sum, r) => sum + r.bonus, 0),
  };

  const months = { current: salaryMonth("current"), previous: salaryMonth("previous") };
  return NextResponse.json({ rows, totals, months });
}
