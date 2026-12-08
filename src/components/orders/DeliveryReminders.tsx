"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Bell, Clock, Truck, X } from "lucide-react";
import { playAlertSound, unlockAlertSound } from "@/lib/alertSound";
import { deliveryStage, OVERDUE_REPEAT_MS } from "@/lib/deliveryStage";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/cn";

type DueOrder = {
  id: string;
  customerName: string;
  customerPhone: string;
  customerAddress: string | null;
  items: { name: string; qty: number }[];
  status: string;
  deliveryDate: string | null;
  courierName: string | null;
};

type Payload = { enabled: boolean; leadMinutes?: number; sound?: boolean; orders: DueOrder[] };

const POLL_MS = 60_000;
const TICK_MS = 30_000;
const ACK_KEY = "savdo_delivery_ack";
const HEARD_KEY = "savdo_delivery_heard";
const COUNT_EVENT = "savdo-delivery-due-count";

function readSet(key: string) {
  try {
    return new Set<string>(JSON.parse(localStorage.getItem(key) ?? "[]"));
  } catch {
    return new Set<string>();
  }
}

function writeSet(key: string, set: Set<string>) {
  try {
    // Keep it small: only the newest keys matter.
    localStorage.setItem(key, JSON.stringify([...set].slice(-200)));
  } catch {
    /* storage unavailable */
  }
}

/** One key per reminder moment: lead, 15 min, due, and every 15 min while overdue. */
function reminderKey(order: DueOrder, lead: number, now: number) {
  if (!order.deliveryDate) return null;
  const at = new Date(order.deliveryDate);
  const stage = deliveryStage(at, lead, new Date(now));
  if (stage === 0) return null;
  const overdueSlot = stage === 3 ? Math.floor((now - at.getTime()) / OVERDUE_REPEAT_MS) : 0;
  return { key: `${order.id}:${stage}:${overdueSlot}`, stage };
}

function timeText(deliveryDate: string, now: number) {
  const minutes = Math.round((new Date(deliveryDate).getTime() - now) / 60000);
  const abs = Math.abs(minutes);
  const span = abs >= 60 ? `${Math.floor(abs / 60)} soat ${abs % 60} daqiqa` : `${abs} daqiqa`;
  return minutes > 0 ? `${span} qoldi` : `Muddati ${span} o'tdi`;
}

/** Admin-wide delivery deadline reminders: toast cards + sound, plus a bell with the count. */
export function DeliveryReminders({ soundFallback = true }: { soundFallback?: boolean }) {
  const [data, setData] = useState<Payload>({ enabled: false, orders: [] });
  const [now, setNow] = useState(() => Date.now());
  const [acked, setAcked] = useState<Set<string>>(() => new Set());

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/orders/due-soon", { cache: "no-store" });
      if (!res.ok) return;
      const next = (await res.json()) as Payload;
      setData(next);
      window.dispatchEvent(new CustomEvent(COUNT_EVENT, { detail: next.enabled ? next.orders.length : 0 }));
      const time = Date.now();
      setNow(time);

      // Beep once per new reminder moment (remembered across reloads so a refresh stays quiet).
      const lead = next.leadMinutes ?? 60;
      const heard = readSet(HEARD_KEY);
      let loudest: "reminder" | "urgent" | null = null;
      for (const order of next.orders) {
        const info = reminderKey(order, lead, time);
        if (!info || heard.has(info.key)) continue;
        heard.add(info.key);
        loudest = info.stage === 3 ? "urgent" : loudest ?? "reminder";
      }
      if (loudest) {
        writeSet(HEARD_KEY, heard);
        if (next.sound ?? soundFallback) playAlertSound(loudest);
      }
    } catch {
      /* offline: try again next poll */
    }
  }, [soundFallback]);

  useEffect(() => {
    const first = setTimeout(() => {
      setAcked(readSet(ACK_KEY));
      void load();
    }, 0);
    const poll = setInterval(() => void load(), POLL_MS);
    const tick = setInterval(() => setNow(Date.now()), TICK_MS);
    const unlock = () => unlockAlertSound();
    window.addEventListener("pointerdown", unlock, { once: true });
    window.addEventListener("keydown", unlock, { once: true });
    return () => {
      clearTimeout(first);
      clearInterval(poll);
      clearInterval(tick);
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
  }, [load]);

  if (!data.enabled || data.orders.length === 0) return null;

  const lead = data.leadMinutes ?? 60;
  const visible = data.orders
    .map((order) => ({ order, info: reminderKey(order, lead, now) }))
    .filter((entry): entry is { order: DueOrder; info: { key: string; stage: number } } => entry.info !== null)
    .filter((entry) => !acked.has(entry.info.key));

  function acknowledge(key: string) {
    const next = new Set(acked);
    next.add(key);
    setAcked(next);
    writeSet(ACK_KEY, next);
  }

  return (
    <div className="pointer-events-none fixed bottom-[calc(var(--bottom-nav-h)+var(--safe-bottom)+0.75rem)] right-4 z-50 md:bottom-4 flex w-[min(24rem,calc(100vw-2rem))] flex-col gap-2">
      {visible.slice(0, 3).map(({ order, info }) => {
        const overdue = info.stage === 3;
        return (
          <div
            key={info.key}
            role="alert"
            className={cn(
              "pointer-events-auto rounded-xl border bg-surface p-3 shadow-lg",
              overdue ? "border-danger" : "border-warning"
            )}
          >
            <div className="flex items-start gap-2">
              <span className={cn("mt-0.5 shrink-0", overdue ? "text-danger" : "text-warning")}>
                {overdue ? <Truck size={16} /> : <Clock size={16} />}
              </span>
              <div className="min-w-0 flex-1">
                <p className={cn("text-sm font-semibold", overdue ? "text-danger" : "text-foreground")}>
                  {order.deliveryDate ? timeText(order.deliveryDate, now) : ""}
                </p>
                <p className="mt-0.5 truncate text-xs">
                  {order.items.map((i) => `${i.name} ×${i.qty}`).join(", ")}
                </p>
                <p className="mt-1 text-xs text-muted">
                  {order.customerName}
                  {order.customerPhone ? ` · ${order.customerPhone}` : ""}
                  {order.customerAddress ? ` · ${order.customerAddress}` : ""}
                </p>
                <p className="mt-0.5 text-xs text-muted">
                  Yetkazish: {order.deliveryDate ? formatDateTime(order.deliveryDate) : "—"}
                  {order.courierName ? ` · Kuryer: ${order.courierName}` : ""}
                </p>
                <div className="mt-2 flex gap-2">
                  <Link
                    href="/admin/mijozlar?tab=yetkazish"
                    className="rounded-lg bg-accent px-2.5 py-1 text-xs font-medium text-accent-foreground hover:opacity-90"
                  >
                    Buyurtmalar
                  </Link>
                  <button
                    type="button"
                    onClick={() => acknowledge(info.key)}
                    className="rounded-lg border border-border px-2.5 py-1 text-xs font-medium hover:bg-surface-muted"
                  >
                    Ko&apos;rdim
                  </button>
                </div>
              </div>
              <button
                type="button"
                onClick={() => acknowledge(info.key)}
                aria-label="Yopish"
                className="shrink-0 text-muted hover:text-foreground"
              >
                <X size={14} />
              </button>
            </div>
          </div>
        );
      })}
      {visible.length > 3 && (
        <p className="pointer-events-auto self-end rounded-full bg-surface px-3 py-1 text-xs text-muted shadow">
          +{visible.length - 3} ta yana
        </p>
      )}
    </div>
  );
}

/** Header bell: how many deliveries are due soon or overdue, linking to the delivery list. */
export function DeliveryBell() {
  const [count, setCount] = useState(0);

  // Fed by DeliveryReminders' polling, so the app only asks the server once a minute.
  useEffect(() => {
    function onCount(event: Event) {
      setCount((event as CustomEvent<number>).detail);
    }
    window.addEventListener(COUNT_EVENT, onCount);
    return () => window.removeEventListener(COUNT_EVENT, onCount);
  }, []);

  if (count === 0) return null;
  return (
    <Link
      href="/admin/mijozlar?tab=yetkazish"
      className="relative flex h-9 w-9 items-center justify-center rounded-full bg-surface-muted text-warning hover:opacity-80"
      aria-label={`Yetkazib berish eslatmalari: ${count}`}
      title="Yaqinlashayotgan yetkazib berishlar"
    >
      <Bell size={16} />
      <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[10px] font-bold text-white">
        {count}
      </span>
    </Link>
  );
}
