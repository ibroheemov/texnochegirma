"use client";

import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { Field, Input } from "@/components/ui/Field";
import { formatSom } from "@/lib/format";
import { CORRECTION_HINT, useBalanceCorrection, type CorrectionMethod } from "./useBalanceCorrection";

/** Old design: type the amount actually there. Mount it only while open, so it starts from the current balance. */
export function BalanceCorrectionModal({
  balances,
  method: initial,
  onClose,
  onSaved,
}: {
  balances: { cash: number; card: number };
  method: CorrectionMethod;
  onClose: () => void;
  onSaved: () => void;
}) {
  const form = useBalanceCorrection(balances, initial, () => {
    onSaved();
    onClose();
  });
  const { difference } = form;

  return (
    <Modal open onClose={onClose} title={form.method === "CASH" ? "Naqd summani o'zgartirish" : "Kartadagi summani o'zgartirish"}>
      <form
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          void form.save();
        }}
      >
        <div className="flex items-center justify-between rounded-lg bg-surface-muted p-3 text-sm">
          <span className="text-muted">Hozirgi hisob</span>
          <span className="font-semibold">{formatSom(form.current)}</span>
        </div>
        <Field label="Haqiqiy summa (so'm)">
          <Input type="number" min={0} step={1} autoFocus value={form.actual} onChange={(e) => form.setActual(e.target.value)} />
        </Field>
        {difference !== null && difference !== 0 && (
          <p className="-mt-1 text-xs text-muted">
            Farq: <span className="font-semibold text-foreground">{difference > 0 ? "+" : ""}{formatSom(difference)}</span>
          </p>
        )}
        <Field label="Izoh (ixtiyoriy)">
          <Input value={form.note} onChange={(e) => form.setNote(e.target.value)} placeholder="Masalan: kassa sanaldi" />
        </Field>
        <p className="text-xs text-muted">{CORRECTION_HINT}</p>
        {form.error && <p className="text-sm text-danger">{form.error}</p>}
        <Button type="submit" disabled={form.saving || !difference}>
          {form.saving && <Loader2 size={16} className="animate-spin" />}
          Saqlash
        </Button>
      </form>
    </Modal>
  );
}
