"use client";

import { useState } from "react";
import { Check, Loader2, Smartphone } from "lucide-react";
import { formatUzDigits, formatUzLocalInput, uzPhoneDigits } from "@/lib/phone";
import { RfField } from "./RfModal";

/** Sozlamalar: the administrator's own phone for signing in at /login. */
export function LoginPhoneCard({ initialPhone, storeSlug }: { initialPhone: string | null; storeSlug: string }) {
  const [saved, setSaved] = useState(initialPhone);
  const [phone, setPhone] = useState(initialPhone ? formatUzDigits(uzPhoneDigits(initialPhone)) : "");
  const [password, setPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setDone(false);
    const res = await fetch("/api/auth/phone", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ phone, currentPassword: password }),
    });
    const data = await res.json().catch(() => ({}));
    setSaving(false);
    if (!res.ok) {
      setError(data.error ?? "Saqlab bo‘lmadi");
      return;
    }
    setSaved(data.phone);
    setPassword("");
    setDone(true);
  }

  return (
    <form className="card sz-card" onSubmit={save}>
      <div className="sz-head">
        <span className="ic-tile">
          <Smartphone className="ic" size={20} />
        </span>
        <div className="sz-head-text">
          <h3>Kirish</h3>
          <p>
            {saved
              ? `Kabinetga /login sahifasida ${formatUzDigits(uzPhoneDigits(saved))} raqami bilan kirasiz.`
              : "Telefon raqamingizni qo‘shing: do‘kon egasi /login sahifasida telefon raqam bilan kiradi."}{" "}
            Xodimlar /{storeSlug}/login sahifasida login bilan kiradi.
          </p>
        </div>
        {done && (
          <span className="sz-status" role="status">
            <Check className="ic" size={16} /> Saqlandi
          </span>
        )}
      </div>
      <div className="rfm-grid-2">
        <RfField label="Telefon raqam" required>
          <span className="control">
            <span className="sz-prefix" aria-hidden="true">
              +998
            </span>
            <input
              type="tel"
              inputMode="tel"
              value={phone.replace(/^\+998\s?/, "")}
              onChange={(event) => setPhone(formatUzLocalInput(event.target.value))}
              placeholder="90 123 45 67"
              maxLength={14}
              autoComplete="tel"
            />
          </span>
        </RfField>
        <RfField label="Joriy parol" required help="Kirish ma’lumotini o‘zgartirish uchun">
          <span className="control">
            <input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete="current-password"
            />
          </span>
        </RfField>
      </div>
      {error && <div className="alert alert-danger sz-error">{error}</div>}
      <div>
        <button type="submit" className="btn btn-primary" disabled={saving || !password || uzPhoneDigits(phone).length !== 9}>
          {saving && <Loader2 className="ic sz-spin" size={16} />}
          Saqlash
        </button>
      </div>
    </form>
  );
}
