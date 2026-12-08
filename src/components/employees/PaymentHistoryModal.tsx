"use client";

import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Modal } from "@/components/ui/Modal";
import { formatDateTime, formatSom } from "@/lib/format";
import { monthLabel } from "@/lib/salaryMonth";

type Payment = {
  id: string;
  amount: number;
  kind: "SALARY" | "BONUS";
  method: string;
  note: string | null;
  createdAt: string;
  forMonth: string;
};

/** One employee's salary and bonus payments. Mount it only while open, so every opening loads afresh. */
export function PaymentHistoryModal({ employee, onClose }: { employee: { id: string; name: string }; onClose: () => void }) {
  const [payments, setPayments] = useState<Payment[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let stale = false;
    fetch(`/api/payroll/history?employeeId=${encodeURIComponent(employee.id)}`)
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error ?? "Tarixni yuklab bo'lmadi");
        if (!stale) setPayments(data.payments);
      })
      .catch((e: unknown) => {
        if (!stale) setError(e instanceof Error ? e.message : "Tarixni yuklab bo'lmadi");
      });
    return () => {
      stale = true;
    };
  }, [employee.id]);

  const total = (kind: Payment["kind"]) =>
    (payments ?? []).filter((p) => p.kind === kind).reduce((sum, p) => sum + p.amount, 0);

  return (
    <Modal open onClose={onClose} title={`To'lovlar tarixi — ${employee.name}`}>
      {error ? (
        <p className="text-sm text-danger">{error}</p>
      ) : !payments ? (
        <div className="flex justify-center py-10">
          <Loader2 className="animate-spin text-accent" size={24} />
        </div>
      ) : payments.length === 0 ? (
        <p className="py-10 text-center text-sm text-muted">Hali to&apos;lov qilinmagan</p>
      ) : (
        <div className="flex flex-col gap-3">
          <div className="grid grid-cols-2 gap-2 rounded-lg bg-surface-muted p-3 text-center text-xs">
            <div>
              <p className="text-muted">Jami oylik</p>
              <p className="mt-0.5 font-semibold">{formatSom(total("SALARY"))}</p>
            </div>
            <div>
              <p className="text-muted">Jami mukofot</p>
              <p className="mt-0.5 font-semibold">{formatSom(total("BONUS"))}</p>
            </div>
          </div>
          <ul className="flex flex-col divide-y divide-border/60">
            {payments.map((p) => (
              <li key={p.id} className="flex items-start justify-between gap-3 py-2.5">
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-2 text-xs text-muted">
                    <Badge tone={p.kind === "BONUS" ? "accent" : "neutral"}>{p.kind === "BONUS" ? "Mukofot" : "Oylik"}</Badge>
                    {formatDateTime(p.createdAt)} · {p.method === "CARD" ? "karta" : "naqd"}
                  </p>
                  <p className="mt-1 text-xs font-medium">{monthLabel(p.forMonth)} uchun</p>
                  {p.note && <p className="mt-1 break-words text-sm">{p.note}</p>}
                </div>
                <p className="shrink-0 text-sm font-semibold tabular-nums">{formatSom(p.amount)}</p>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Modal>
  );
}
