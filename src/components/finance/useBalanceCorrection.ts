"use client";

import { useState } from "react";

export type CorrectionMethod = "CASH" | "CARD";

export const CORRECTION_HINT = "Farq alohida yozuv sifatida saqlanadi. Eski yozuvlar o‘zgarmaydi.";

/** State and saving shared by the Old and New design "set the real balance" forms. */
export function useBalanceCorrection(balances: { cash: number; card: number }, initial: CorrectionMethod, onSaved: () => void) {
  const [method, setMethod] = useState<CorrectionMethod>(initial);
  // Starts empty: the real amount has to be typed, never accepted by accident.
  const [actual, setActual] = useState("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const current = method === "CASH" ? balances.cash : balances.card;
  const difference = actual.trim() === "" ? null : Number(actual) - current;

  function pick(next: CorrectionMethod) {
    setMethod(next);
    setActual("");
    setError("");
  }

  async function save() {
    if (saving) return;
    setSaving(true);
    setError("");
    const res = await fetch("/api/ledger/balance", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ method, actual, note }),
    });
    setSaving(false);
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setError(data.error ?? "Xatolik yuz berdi");
      return;
    }
    onSaved();
  }

  return { method, pick, actual, setActual, note, setNote, saving, error, current, difference, save };
}
