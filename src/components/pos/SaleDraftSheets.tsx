"use client";

import { useState } from "react";
import { CalendarClock, Inbox, Loader2, Play, Trash2, User } from "lucide-react";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { formatSom } from "@/lib/format";
import { formatDraftNumber, isDraftExpired, type SaleDraftDto } from "@/lib/saleDrafts";
import { DeliveryDatePicker, DeliveryTimePicker } from "./DeliveryDateTimeFields";
import type { PosSale } from "./usePosSale";

function tomorrow() {
  const d = new Date(Date.now() + 86400000);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function fmtDateTime(iso: string) {
  const d = new Date(iso);
  return `${String(d.getDate()).padStart(2, "0")}.${String(d.getMonth() + 1).padStart(2, "0")}.${d.getFullYear()} ${String(
    d.getHours()
  ).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

/** "Kechiktirish": asks until when the customer will come back, then saves the cart as a postponed sale. */
export function PostponeSheet({ s }: { s: PosSale }) {
  const [date, setDate] = useState(tomorrow);
  const [time, setTime] = useState("18:00");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  function close() {
    if (busy) return;
    s.setPostponeOpen(false);
    setError("");
  }

  async function submit() {
    setError("");
    if (!date || !time) {
      setError("Sana va vaqtni tanlang");
      return;
    }
    setBusy(true);
    try {
      await s.postponeSale(new Date(`${date}T${time}`).toISOString(), note.trim());
      setNote("");
      setDate(tomorrow());
      s.setPostponeOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Kechiktirib bo'lmadi");
    } finally {
      setBusy(false);
    }
  }

  return (
    <BottomSheet
      open={s.postponeOpen}
      onClose={close}
      busy={busy}
      title="Savdoni kechiktirish"
      description={`${s.totalQty} dona · ${formatSom(s.total)}. Savat saqlanadi, keyin istalgan kassada davom ettirasiz.`}
      footer={
        <div className="flex gap-2">
          <Button variant="secondary" size="lg" className="flex-1 md:h-10 md:text-sm" onClick={close} disabled={busy}>
            Bekor qilish
          </Button>
          <Button size="lg" className="flex-1 md:h-10 md:text-sm" onClick={() => void submit()} disabled={busy}>
            {busy && <Loader2 size={16} className="animate-spin" />}
            Kechiktirish
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="grid grid-cols-2 gap-2">
          <div className="flex flex-col gap-1.5 text-sm font-medium text-muted md:text-xs">
            Qaytish sanasi *
            <DeliveryDatePicker value={date} onChange={setDate} min={s.today()} />
          </div>
          <div className="flex flex-col gap-1.5 text-sm font-medium text-muted md:text-xs">
            Vaqti *
            <DeliveryTimePicker value={time} onChange={setTime} />
          </div>
        </div>
        <label className="flex flex-col gap-1.5 text-sm font-medium text-muted md:text-xs">
          Izoh
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={3}
            maxLength={500}
            placeholder="Masalan: pulini olib keladi"
            className="resize-none rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground outline-none focus:border-accent"
          />
        </label>
        {error && <p className="text-sm text-danger">{error}</p>}
      </div>
    </BottomSheet>
  );
}

/** List of postponed (and unfinished) sales: continue one in the cart, or delete it. */
export function DraftsSheet({ s }: { s: PosSale }) {
  const [busyId, setBusyId] = useState<string | null>(null);

  async function resume(draft: SaleDraftDto) {
    if (s.cart.length && !window.confirm("Savatdagi joriy mahsulotlar almashtiriladi. Davom etasizmi?")) return;
    setBusyId(draft.id);
    try {
      await s.resumeDraft(draft);
      s.setDraftsOpen(false);
    } finally {
      setBusyId(null);
    }
  }

  async function remove(draft: SaleDraftDto) {
    if (!window.confirm(`#${formatDraftNumber(draft.number)} savdo o'chirilsinmi? Buni qaytarib bo'lmaydi.`)) return;
    setBusyId(draft.id);
    try {
      await s.deleteDraft(draft.id);
    } finally {
      setBusyId(null);
    }
  }

  const list = s.waitingDrafts;

  return (
    <BottomSheet
      open={s.draftsOpen}
      onClose={() => s.setDraftsOpen(false)}
      title="Kechiktirilgan savdolar"
      description={list.length ? `${list.length} ta savdo kutilmoqda` : undefined}
      size="full"
      desktopClassName="md:max-w-lg"
      bodyClassName="bg-background md:bg-surface pt-4"
    >
      {s.draftsLoading && list.length === 0 ? (
        <div className="flex justify-center py-16 text-accent">
          <Loader2 className="animate-spin" size={24} />
        </div>
      ) : list.length === 0 ? (
        <div className="flex flex-col items-center gap-3 py-16 text-center text-muted">
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-surface-muted">
            <Inbox size={26} />
          </span>
          <p className="text-sm font-medium text-foreground">Kechiktirilgan savdolar yo&apos;q</p>
          <p className="max-w-xs text-sm">
            Mijoz keyinroq qaytsa, savatni &quot;Kechiktirish&quot; tugmasi bilan saqlab qo&apos;ying.
          </p>
        </div>
      ) : (
        <ul className="flex flex-col gap-3">
          {list.map((draft) => {
            const expired = isDraftExpired(draft);
            const busy = busyId === draft.id;
            return (
              <li key={draft.id} className="rounded-2xl border border-border bg-surface p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-sm font-semibold">#{formatDraftNumber(draft.number)}</span>
                      {draft.kind === "POSTPONED" ? (
                        expired ? (
                          <Badge tone="danger">Muddati o&apos;tgan</Badge>
                        ) : (
                          <Badge tone="warning">Kechiktirilgan</Badge>
                        )
                      ) : (
                        <Badge tone="info">Yakunlanmagan</Badge>
                      )}
                    </div>
                    <p className="mt-1 flex items-center gap-1 truncate text-sm text-muted">
                      <User size={13} className="shrink-0" />
                      {draft.customerName ?? "Mijoz tanlanmagan"}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-base font-bold">{formatSom(draft.total)}</p>
                    <p className="text-xs text-muted">{draft.itemCount} dona</p>
                  </div>
                </div>
                <p className="mt-2 line-clamp-2 text-xs text-muted">
                  {draft.lines.map((l) => `${l.product.name} ×${l.qty}`).join(", ") || "Tovarlar o'chirilgan"}
                </p>
                {draft.expiresAt && (
                  <p className="mt-2 flex items-center gap-1 text-xs text-muted">
                    <CalendarClock size={13} />
                    {fmtDateTime(draft.expiresAt)} gacha · {draft.createdByName}
                  </p>
                )}
                {draft.note && <p className="mt-2 rounded-lg bg-surface-muted px-3 py-2 text-sm">{draft.note}</p>}
                <div className="mt-3 flex gap-2">
                  <Button
                    variant="secondary"
                    className="h-11 w-11 shrink-0 px-0 text-danger md:h-9 md:w-9"
                    onClick={() => void remove(draft)}
                    disabled={busy}
                    aria-label={`#${formatDraftNumber(draft.number)} savdoni o'chirish`}
                  >
                    <Trash2 size={16} />
                  </Button>
                  <Button className="h-11 flex-1 md:h-9" onClick={() => void resume(draft)} disabled={busy}>
                    {busy ? <Loader2 size={16} className="animate-spin" /> : <Play size={16} />}
                    Davom ettirish
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </BottomSheet>
  );
}
