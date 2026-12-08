"use client";

import { useEffect, useState } from "react";
import { Loader2, Users, UserX, Wallet, Banknote, CheckCircle2, Gift, History } from "lucide-react";
import { ActionMenu } from "@/components/ui/ActionMenu";
import { Card } from "@/components/ui/Card";
import { PaymentHistoryModal } from "./PaymentHistoryModal";
import { StatCard } from "@/components/ui/StatCard";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { Field, Input } from "@/components/ui/Field";
import { formatSom } from "@/lib/format";
import { cn } from "@/lib/cn";
import { monthLabel } from "@/lib/salaryMonth";
import { CHIP, CHIP_ACTIVE } from "@/components/ui/chips";

type Period = "today" | "week" | "month" | "prev";
type Month = "current" | "previous";
type Months = Record<Month, string>;

type Row = {
  id: string;
  name: string;
  salaryType: "MONTHLY" | "DAILY" | "HOURLY";
  totalHours?: number;
  salary: number;
  presentDays: number;
  /** Arrived today, leaving time not in yet: today is not in presentDays or pay. */
  inProgress: boolean;
  absentDays: number;
  deduction: number;
  partialDays: number;
  partialDeduction: number;
  pay: number;
  paid: number;
  remaining: number;
  bonus: number;
  salesCount: number;
  salesTotal: number;
  salesProfit: number;
};

type PayKind = "SALARY" | "BONUS";
type Totals = { employeeCount: number; totalAbsentDays: number; totalPay: number; totalPaid: number; totalBonus: number };
const EMPTY_TOTALS: Totals = { employeeCount: 0, totalAbsentDays: 0, totalPay: 0, totalPaid: 0, totalBonus: 0 };

/** What is left between the earned salary and what was paid: still owed, overpaid, or settled. */
function Balance({ pay, paid }: { pay: number; paid: number }) {
  if (paid > pay) return <span className="font-medium text-warning">Ortiqcha to&apos;langan: {formatSom(paid - pay)}</span>;
  if (pay > paid) return <span className="font-semibold">{formatSom(pay - paid)}</span>;
  return pay > 0 ? <Badge tone="accent">To&apos;landi</Badge> : <span className="text-muted">—</span>;
}

export function OylikTab({ employees }: { employees: { id: string; name: string }[] }) {
  const [period, setPeriod] = useState<Period>("month");
  const [employeeId, setEmployeeId] = useState("all");
  const [rows, setRows] = useState<Row[]>([]);
  const [totals, setTotals] = useState<Totals>(EMPTY_TOTALS);
  const [months, setMonths] = useState<Months | null>(null);
  const [loading, setLoading] = useState(true);
  const [payTarget, setPayTarget] = useState<{ row: Row; kind: PayKind } | null>(null);
  const [historyRow, setHistoryRow] = useState<Row | null>(null);

  async function load() {
    setLoading(true);
    const params = new URLSearchParams({ period });
    if (employeeId !== "all") params.set("employeeId", employeeId);
    const res = await fetch(`/api/payroll?${params.toString()}`);
    const data = await res.json();
    setRows(data.rows ?? []);
    setTotals(data.totals ?? EMPTY_TOTALS);
    setMonths(data.months ?? null);
    setLoading(false);
  }

  const actionsFor = (row: Row) => [
    { label: "To'lash", icon: Banknote, onClick: () => setPayTarget({ row, kind: "SALARY" }) },
    { label: "Mukofot", icon: Gift, onClick: () => setPayTarget({ row, kind: "BONUS" }) },
    { label: "To'lovlar tarixi", icon: History, onClick: () => setHistoryRow(row) },
  ];

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [period, employeeId]);

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3 md:gap-4 xl:grid-cols-5">
        <StatCard label="Xodimlar" value={String(totals.employeeCount)} icon={Users} />
        <StatCard label="Jami kelmagan kunlar" value={String(totals.totalAbsentDays)} icon={UserX} />
        <StatCard label="Jami hisoblangan" value={formatSom(totals.totalPay)} icon={Wallet} />
        <StatCard label="To'langan" value={formatSom(totals.totalPaid)} icon={CheckCircle2} />
        <StatCard label="Mukofotlar" value={formatSom(totals.totalBonus)} icon={Gift} />
      </div>

      <Card className="p-4">
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              ["today", "Bugun"],
              ["week", "Hafta"],
              ["month", "Oy"],
              ["prev", "O'tgan oy"],
            ] as [Period, string][]
          ).map(([key, label]) => (
            <button
              key={key}
              onClick={() => setPeriod(key)}
              className={cn(
                CHIP,
                period === key && CHIP_ACTIVE
              )}
            >
              {label}
            </button>
          ))}
          <select
            value={employeeId}
            onChange={(e) => setEmployeeId(e.target.value)}
            className="ml-auto h-9 rounded-lg border border-border bg-background px-2 text-xs outline-none focus:border-accent max-md:ml-0 max-md:h-11 max-md:w-full max-md:text-sm"
          >
            <option value="all">Barcha xodimlar</option>
            {employees.map((e) => (
              <option key={e.id} value={e.id}>
                {e.name}
              </option>
            ))}
          </select>
        </div>

        <div className="mt-4 md:overflow-x-auto">
          {loading ? (
            <div className="flex justify-center py-16">
              <Loader2 className="animate-spin text-accent" size={24} />
            </div>
          ) : rows.length === 0 ? (
            <p className="py-16 text-center text-sm text-muted">Ma&apos;lumot topilmadi</p>
          ) : (
            <>
            {/* Phones: one card per employee with the period's pay; the actions pop up from the ⋮ button. */}
            <ul className="flex flex-col gap-3 md:hidden">
              {rows.map((r) => (
                <li key={r.id} className="rounded-xl border border-border p-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-[15px] font-semibold">{r.name}</p>
                      <p className="text-xs text-muted">
                        {r.presentDays} kun ishladi
                        {r.totalHours != null && ` · ${r.totalHours} soat`}
                      </p>
                      {r.inProgress && <p className="text-xs text-warning">Bugun ishda · hali hisoblanmadi</p>}
                    </div>
                    <div className="flex shrink-0 items-start gap-2">
                      <div className="text-right">
                        <p className="text-xs text-muted">Hisoblangan</p>
                        <p className="text-base font-bold tabular-nums">{formatSom(r.pay)}</p>
                      </div>
                      <ActionMenu label={`${r.name} — amallar`} actions={actionsFor(r)} className="tap h-11 w-11 rounded-full" />
                    </div>
                  </div>
                  <dl className="mt-2.5 flex flex-col gap-1 rounded-lg bg-surface-muted px-3 py-2 text-xs">
                    {r.absentDays > 0 && (
                      <div className="flex justify-between gap-3">
                        <dt className="text-muted">Kelmagan: {r.absentDays} kun</dt>
                        <dd className="text-danger">−{formatSom(r.deduction)}</dd>
                      </div>
                    )}
                    {r.partialDays > 0 && (
                      <div className="flex justify-between gap-3">
                        <dt className="text-muted">Kech/erta ketgan: {r.partialDays}</dt>
                        <dd className="text-warning">−{formatSom(r.partialDeduction)}</dd>
                      </div>
                    )}
                    <div className="flex justify-between gap-3">
                      <dt className="text-muted">To&apos;langan</dt>
                      <dd>{formatSom(r.paid)}</dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt className="text-muted">To&apos;lanishi kerak</dt>
                      <dd>
                        <Balance pay={r.pay} paid={r.paid} />
                      </dd>
                    </div>
                    {r.bonus > 0 && (
                      <div className="flex justify-between gap-3">
                        <dt className="text-muted">Mukofot</dt>
                        <dd className="font-medium text-accent">+{formatSom(r.bonus)}</dd>
                      </div>
                    )}
                  </dl>
                </li>
              ))}
            </ul>
            <table className="hidden w-full min-w-[860px] border-collapse text-sm md:table">
              <thead>
                <tr className="border-b border-border text-left text-xs uppercase text-muted">
                  <th className="py-2 pr-3 font-medium">Xodim</th>
                  <th className="py-2 pr-3 font-medium">Ishlagan kunlar</th>
                  <th className="py-2 pr-3 font-medium">Kelmagan kunlar</th>
                  <th className="py-2 pr-3 font-medium">Kech/erta ketgan</th>
                  <th className="py-2 pr-3 font-medium">Hisoblangan</th>
                  <th className="py-2 pr-3 font-medium">To&apos;langan</th>
                  <th className="py-2 pr-3 font-medium">To&apos;lanishi kerak</th>
                  <th className="py-2 pr-3 font-medium">Mukofot</th>
                  <th className="py-2 pl-3 text-right font-medium" />
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className="border-b border-border/60 last:border-0">
                    <td className="py-2.5 pr-3 font-medium">{r.name}</td>
                    <td className="py-2.5 pr-3">
                      {r.presentDays}
                      {r.totalHours != null && <span className="text-muted"> · {r.totalHours} soat</span>}
                      {r.inProgress && <span className="block text-xs text-warning">Bugun ishda · hali hisoblanmadi</span>}
                    </td>
                    <td className="py-2.5 pr-3 text-muted">
                      {r.absentDays > 0 ? (
                        <span className="text-danger">
                          {r.absentDays} · −{formatSom(r.deduction)}
                        </span>
                      ) : (
                        "0"
                      )}
                    </td>
                    <td className="py-2.5 pr-3 text-muted">
                      {r.partialDays > 0 ? (
                        <span className="text-warning">
                          {r.partialDays} · −{formatSom(r.partialDeduction)}
                        </span>
                      ) : (
                        "0"
                      )}
                    </td>
                    <td className="py-2.5 pr-3 font-semibold">{formatSom(r.pay)}</td>
                    <td className="py-2.5 pr-3">{formatSom(r.paid)}</td>
                    <td className="py-2.5 pr-3">
                      <Balance pay={r.pay} paid={r.paid} />
                    </td>
                    <td className="py-2.5 pr-3">
                      {r.bonus > 0 ? <span className="font-medium text-accent">+{formatSom(r.bonus)}</span> : <span className="text-muted">—</span>}
                    </td>
                    <td className="py-2.5 pl-3 text-right">
                      <ActionMenu label={`${r.name} — amallar`} actions={actionsFor(r)} className="h-8 w-8 rounded-lg" />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            </>
          )}
        </div>
      </Card>

      {historyRow && <PaymentHistoryModal employee={historyRow} onClose={() => setHistoryRow(null)} />}
      <PaySalaryModal
        row={payTarget?.row ?? null}
        kind={payTarget?.kind ?? "SALARY"}
        period={period}
        months={months}
        onClose={() => setPayTarget(null)}
        onPaid={() => {
          setPayTarget(null);
          load();
        }}
      />
    </div>
  );
}

function PaySalaryModal({
  row,
  kind,
  period,
  months,
  onClose,
  onPaid,
}: {
  row: Row | null;
  kind: PayKind;
  period: Period;
  months: Months | null;
  onClose: () => void;
  onPaid: () => void;
}) {
  // Mounted per row so the form starts fresh each time it opens.
  if (!row || !months) return null;
  return <PaySalaryForm key={`${row.id}:${kind}`} row={row} kind={kind} period={period} months={months} onClose={onClose} onPaid={onPaid} />;
}

function PaySalaryForm({
  row: viewed,
  kind,
  period,
  months,
  onClose,
  onPaid,
}: {
  row: Row;
  kind: PayKind;
  period: Period;
  months: Months;
  onClose: () => void;
  onPaid: () => void;
}) {
  const [month, setMonth] = useState<Month>(period === "prev" ? "previous" : "current");
  // The figures of the chosen month. The table's row already is them when it shows that month.
  const shown = period === "month" ? "current" : period === "prev" ? "previous" : null;
  const [loaded, setLoaded] = useState<{ month: Month; row: Row } | null>(null);
  const known = shown === month ? viewed : loaded?.month === month ? loaded.row : null;

  useEffect(() => {
    if (shown === month) return;
    let stale = false;
    fetch(`/api/payroll?period=${month === "previous" ? "prev" : "month"}&employeeId=${encodeURIComponent(viewed.id)}`)
      .then((res) => res.json())
      .then((data) => {
        const found = (data.rows as Row[] | undefined)?.[0];
        if (!stale && found) setLoaded({ month, row: found });
      })
      .catch(() => {});
    return () => {
      stale = true;
    };
  }, [month, shown, viewed.id]);

  // Until the month's figures arrive, show none rather than another period's.
  const row = known ?? { ...viewed, pay: 0, paid: 0, remaining: 0, bonus: 0, presentDays: 0, absentDays: 0, salesCount: 0, salesTotal: 0, salesProfit: 0, inProgress: false };
  const bonus = kind === "BONUS";
  // Left empty by the user, the field offers what is still owed for the chosen month.
  const [typed, setTyped] = useState<string | null>(null);
  const amount = typed ?? (!bonus && row.remaining > 0 ? String(row.remaining) : "");
  const [method, setMethod] = useState<"CASH" | "CARD">("CASH");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function pay() {
    if (!(Number(amount) > 0)) {
      setError("Summani kiriting");
      return;
    }
    if (bonus && note.trim().length < 3) {
      setError("Mukofot sababini yozing");
      return;
    }
    setSaving(true);
    setError("");
    const res = await fetch("/api/payroll/pay", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ employeeId: row.id, amount: Number(amount), method, note, kind, month }),
    });
    setSaving(false);
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setError(data.error ?? "Xatolik yuz berdi");
      return;
    }
    onPaid();
  }

  return (
    <Modal open onClose={onClose} title={`${bonus ? "Mukofot berish" : "Oylik to'lash"} — ${row.name}`}>
      <div className="flex flex-col gap-3">
        <Field label="Qaysi oy uchun">
          <div className="grid grid-cols-2 gap-2">
            {(["current", "previous"] as const).map((key) => (
              <button
                key={key}
                type="button"
                aria-pressed={month === key}
                onClick={() => {
                  setMonth(key);
                  setTyped(null);
                }}
                className={cn(
                  "rounded-lg border border-border py-2 text-xs font-medium text-muted",
                  month === key && "border-accent bg-accent-soft text-accent"
                )}
              >
                {monthLabel(months[key])}
              </button>
            ))}
          </div>
        </Field>

        {bonus && (
          <div className="rounded-lg border border-border p-3">
            <p className="text-xs font-medium text-muted">Ko&apos;rsatkichlar — {monthLabel(months[month])}</p>
            <div className="mt-2 grid grid-cols-2 gap-2 text-center text-xs">
              <div className="rounded-lg bg-surface-muted p-2">
                <p className="text-muted">Savdolar</p>
                <p className="mt-0.5 font-semibold">{row.salesCount} ta</p>
              </div>
              <div className="rounded-lg bg-surface-muted p-2">
                <p className="text-muted">Savdo summasi</p>
                <p className="mt-0.5 font-semibold">{formatSom(row.salesTotal)}</p>
              </div>
              <div className="rounded-lg bg-surface-muted p-2">
                <p className="text-muted">Foyda</p>
                <p className="mt-0.5 font-semibold">{formatSom(row.salesProfit)}</p>
              </div>
              <div className="rounded-lg bg-surface-muted p-2">
                <p className="text-muted">Davomat</p>
                <p className="mt-0.5 font-semibold">
                  {row.presentDays} kun
                  <span className={row.absentDays > 0 ? " text-danger" : " text-muted"}> · {row.absentDays} kelmagan</span>
                </p>
              </div>
            </div>
          </div>
        )}
        {bonus ? (
          <p className="rounded-lg bg-surface-muted p-3 text-xs text-muted">
            Mukofot hisoblangan oylikka qo&apos;shimcha to&apos;lov hisoblanadi va to&apos;lanishi kerak bo&apos;lgan oylikni kamaytirmaydi.
            Shu oy uchun berilgan mukofotlar: <span className="font-semibold text-foreground">{formatSom(row.bonus)}</span>
          </p>
        ) : (
        <div className="grid grid-cols-3 gap-2 rounded-lg bg-surface-muted p-3 text-center text-xs">
          <div>
            <p className="text-muted">Hisoblangan</p>
            <p className="mt-0.5 font-semibold">{formatSom(row.pay)}</p>
          </div>
          <div>
            <p className="text-muted">To&apos;langan</p>
            <p className="mt-0.5 font-semibold">{formatSom(row.paid)}</p>
          </div>
          <div>
            <p className="text-muted">To&apos;lanishi kerak</p>
            <p className="mt-0.5 font-semibold text-accent">{formatSom(row.remaining)}</p>
          </div>
        </div>
        )}

        {!bonus && row.inProgress && (
          <p role="status" className="rounded-lg bg-warning-soft p-3 text-xs font-medium text-warning">
            Bugungi kun hisobga kirmagan: ketgan vaqti hali belgilanmagan.
          </p>
        )}

        <Field label="Summa (so'm)">
          <Input type="number" value={amount} onChange={(e) => setTyped(e.target.value)} autoFocus />
        </Field>

        <Field label="To'lov turi">
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                ["CASH", "Naqd"],
                ["CARD", "Karta"],
              ] as ["CASH" | "CARD", string][]
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setMethod(key)}
                className={cn(
                  "rounded-lg border border-border py-2 text-xs font-medium text-muted",
                  method === key && "border-accent bg-accent-soft text-accent"
                )}
              >
                {label}
              </button>
            ))}
          </div>
        </Field>

        <Field label={bonus ? "Sabab (majburiy)" : "Izoh (ixtiyoriy)"}>
          <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder={bonus ? "Masalan: oylik rejadan oshirib bajardi" : "Masalan: avans"} />
        </Field>

        {error && <p className="text-sm text-danger">{error}</p>}

        <Button onClick={pay} disabled={saving || !known}>
          {saving && <Loader2 size={16} className="animate-spin" />}
          {bonus ? "Mukofot berish" : "To'lash"}
        </Button>
        <p className="text-center text-[11px] text-muted">
          To&apos;lov Moliya &rarr; Chiqim bo&apos;limiga &quot;{bonus ? "Mukofot" : "Oylik"}&quot; toifasida yoziladi.
        </p>
      </div>
    </Modal>
  );
}
