"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Field, Input, Select } from "@/components/ui/Field";

async function send(url: string, method: string, body: unknown) {
  const res = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? "Xatolik");
  return data;
}

export function AddCardForm() {
  const [number, setNumber] = useState("");
  const [holderName, setHolderName] = useState("");
  const [label, setLabel] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const router = useRouter();

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      await send("/api/platform/cards", "POST", { number, holderName, label });
      setNumber("");
      setHolderName("");
      setLabel("");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Xatolik");
    }
    setSaving(false);
  }

  return (
    <form onSubmit={save} className="flex flex-col gap-3">
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Karta raqami">
          <Input
            inputMode="numeric"
            value={number}
            onChange={(e) => setNumber(e.target.value.replace(/\D/g, "").slice(0, 16).replace(/(\d{4})(?=\d)/g, "$1 "))}
            placeholder="8600 1234 5678 9012"
          />
        </Field>
        <Field label="Karta egasi (to'lovchiga ko'rinadi)">
          <Input value={holderName} onChange={(e) => setHolderName(e.target.value)} placeholder="SHOHJAHON I." />
        </Field>
        <Field label="Izoh (faqat sizga)">
          <Input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="NBU Humo" />
        </Field>
      </div>
      {error && <p className="text-sm text-danger">{error}</p>}
      <div>
        <Button type="submit" size="sm" disabled={saving || number.replace(/\D/g, "").length !== 16 || !holderName.trim()}>
          {saving && <Loader2 size={14} className="animate-spin" />}
          Karta qo&apos;shish
        </Button>
      </div>
    </form>
  );
}

export function CardToggle({ cardId, active }: { cardId: string; active: boolean }) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const router = useRouter();
  return (
    <span className="flex items-center gap-2">
      <Button
        size="sm"
        variant={active ? "ghost" : "secondary"}
        disabled={saving}
        onClick={async () => {
          setSaving(true);
          setError("");
          try {
            await send(`/api/platform/cards/${cardId}`, "PATCH", { active: !active });
            router.refresh();
          } catch (err) {
            setError(err instanceof Error ? err.message : "Xatolik");
          }
          setSaving(false);
        }}
      >
        {active ? "O'chirish" : "Yoqish"}
      </Button>
      {error && <span className="text-xs text-danger">{error}</span>}
    </span>
  );
}

export function PasteNotification() {
  const [text, setText] = useState("");
  const [result, setResult] = useState("");
  const [saving, setSaving] = useState(false);
  const router = useRouter();
  const OUTCOME: Record<string, string> = {
    matched: "Hisobga mos keldi va to'landi",
    unmatched: "Saqlandi, lekin hech bir hisobga mos kelmadi",
    "not-a-pool-card": "Bu karta ro'yxatda yo'q: saqlanmadi",
    duplicate: "Bu xabar allaqachon saqlangan",
  };

  return (
    <div className="flex flex-col gap-2">
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={6}
        className="rounded-lg border border-border bg-background p-3 font-mono text-xs outline-none focus:border-accent"
        placeholder={"🟢 Perevod na kartu\n➕ 299 000.00 UZS\n💳 ***3522\n📍 NBU P2P HUMO UZCARD, UZ\n🕓 03.12.26 17:32\n💵 1 234 567.00 UZS"}
      />
      <div className="flex items-center gap-3">
        <Button
          size="sm"
          variant="secondary"
          disabled={saving || !text.trim()}
          onClick={async () => {
            setSaving(true);
            setResult("");
            try {
              const data = await send("/api/platform/card-payments", "POST", { text });
              setResult(OUTCOME[data.result.outcome] + (data.result.reason ? `: ${data.result.reason}` : ""));
              setText("");
              router.refresh();
            } catch (err) {
              setResult(err instanceof Error ? err.message : "Xatolik");
            }
            setSaving(false);
          }}
        >
          Xabarni qo&apos;shish
        </Button>
        {result && <span className="text-sm text-muted">{result}</span>}
      </div>
    </div>
  );
}

export function UnmatchedActions({ paymentId, invoices }: { paymentId: string; invoices: { id: string; label: string }[] }) {
  const [invoiceId, setInvoiceId] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const router = useRouter();

  async function act(body: Record<string, unknown>) {
    setSaving(true);
    setError("");
    try {
      await send(`/api/platform/card-payments/${paymentId}`, "POST", body);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Xatolik");
    }
    setSaving(false);
  }

  return (
    <span className="flex flex-wrap items-center gap-2">
      <Select value={invoiceId} onChange={(e) => setInvoiceId(e.target.value)} className="h-8 text-xs md:h-8">
        <option value="">Hisobni tanlang…</option>
        {invoices.map((i) => (
          <option key={i.id} value={i.id}>
            {i.label}
          </option>
        ))}
      </Select>
      <Button size="sm" disabled={saving || !invoiceId} onClick={() => act({ action: "attach", invoiceId })}>
        Biriktirish
      </Button>
      <Button
        size="sm"
        variant="ghost"
        disabled={saving}
        onClick={() => {
          const note = window.prompt("Nega e'tiborsiz? (masalan: shaxsiy o'tkazma)");
          if (note !== null) void act({ action: "ignore", note });
        }}
      >
        E&apos;tiborsiz
      </Button>
      {error && <span className="text-xs text-danger">{error}</span>}
    </span>
  );
}
