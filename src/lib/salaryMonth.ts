// The month a salary or bonus payment is for, kept as "YYYY-MM". A payment made on 3 December for November's work
// belongs to November.

const MONTH_NAMES = [
  "Yanvar",
  "Fevral",
  "Mart",
  "Aprel",
  "May",
  "Iyun",
  "Iyul",
  "Avgust",
  "Sentabr",
  "Oktabr",
  "Noyabr",
  "Dekabr",
];

export function monthKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

/** The current month, or the one before it. */
export function salaryMonth(which: "current" | "previous", now = new Date()) {
  return monthKey(new Date(now.getFullYear(), now.getMonth() - (which === "previous" ? 1 : 0), 1));
}

/** "2026-11" → "Noyabr 2026". */
export function monthLabel(key: string) {
  const [year, month] = key.split("-").map(Number);
  return MONTH_NAMES[month - 1] ? `${MONTH_NAMES[month - 1]} ${year}` : key;
}
