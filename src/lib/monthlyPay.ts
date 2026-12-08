import { isoWeekday } from "./workDays";

// A monthly salary is paid for the month's working days. Each one is worth salary ÷ (working days in that calendar
// month), so missing none gives exactly the salary, whatever the days off. Days off are neither paid extra nor
// docked.

/** How one working day of the period went. "pending" is a today that isn't decided yet. */
export type DayOutcome = { worked: number } | "absent" | "pending";

function workingDaysInMonth(date: Date, workDays: number[]) {
  const year = date.getFullYear();
  const month = date.getMonth();
  const length = new Date(year, month + 1, 0).getDate();
  let count = 0;
  for (let day = 1; day <= length; day++) if (workDays.includes(isoWeekday(new Date(year, month, day)))) count += 1;
  return count;
}

/**
 * Pay for `days` days from `from`. `outcome` says how each working day went; `worked` is the share of the shift
 * covered (1 for a full day, less when late or early arrivals are docked).
 */
export function monthlyPay(
  salary: number,
  workDays: number[],
  from: Date,
  days: number,
  outcome: (date: Date) => DayOutcome
) {
  let earned = 0;
  let absent = 0;
  let partial = 0;
  let partialDays = 0;
  for (let i = 0; i < days; i++) {
    const date = new Date(from);
    date.setDate(date.getDate() + i);
    if (!workDays.includes(isoWeekday(date))) continue;
    const rate = salary / workingDaysInMonth(date, workDays);
    const result = outcome(date);
    if (result === "absent") absent += rate;
    else if (result !== "pending") {
      earned += rate * result.worked;
      if (result.worked < 1) {
        partial += rate * (1 - result.worked);
        partialDays += 1;
      }
    }
  }
  // Rounded once, at the end, so a full month adds up to the salary to the so'm.
  return {
    pay: Math.round(earned),
    deduction: Math.round(absent),
    partialDeduction: Math.round(partial),
    partialDays,
  };
}
