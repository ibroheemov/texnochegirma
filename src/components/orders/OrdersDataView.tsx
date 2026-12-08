"use client";

import { useEffect, useState } from "react";
import { Loader2, Package, Clock, Truck, CheckCircle2, XCircle, Phone, MapPin } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { StatCard } from "@/components/ui/StatCard";
import { formatSom, formatDateTime } from "@/lib/format";
import { cn } from "@/lib/cn";
import { yandexMapsUrl, googleMapsUrl } from "@/lib/mapLinks";
import { useIsPhone } from "@/lib/useIsPhone";

type OrderStatus = "PENDING" | "CONFIRMED" | "OUT_FOR_DELIVERY" | "DELIVERED" | "CANCELED" | "FAILED";
type PaymentFilter = "all" | "CASH" | "CARD" | "CREDIT" | "MIXED";
type Period = "all" | "today" | "week" | "month";

type OrderItem = { name: string; qty: number; price: number };
type Order = {
  id: string;
  number: number;
  customerName: string;
  customerPhone: string;
  extraPhone: string | null;
  customerAddress: string | null;
  customerLat: number | null;
  customerLng: number | null;
  items: OrderItem[];
  total: number;
  paymentMethod: string;
  status: OrderStatus;
  source: string;
  deliveryDate: string | null;
  createdAt: string;
};

type Stats = {
  total: number;
  pending: number;
  outForDelivery: number;
  delivered: number;
  failed: number;
  awaitingDelivery: number;
};

const STATUS_LABEL: Record<OrderStatus, string> = {
  PENDING: "Yangi",
  CONFIRMED: "Tasdiqlangan",
  OUT_FOR_DELIVERY: "Yetkazilmoqda",
  DELIVERED: "Yetkazildi",
  CANCELED: "Bekor qilindi",
  FAILED: "Muvaffaqiyatsiz",
};

const STATUS_TONE: Record<OrderStatus, "neutral" | "accent" | "danger" | "warning" | "info"> = {
  PENDING: "info",
  CONFIRMED: "warning",
  OUT_FOR_DELIVERY: "warning",
  DELIVERED: "accent",
  CANCELED: "danger",
  FAILED: "danger",
};

const PAYMENT_LABEL: Record<string, string> = { CASH: "Naqd", CARD: "Karta", CREDIT: "Nasiya", MIXED: "Aralash" };

const emptyStats: Stats = { total: 0, pending: 0, outForDelivery: 0, delivered: 0, failed: 0, awaitingDelivery: 0 };

export function OrdersDataView({ variant }: { variant: "orders" | "delivery" }) {
  const [period, setPeriod] = useState<Period>(variant === "delivery" ? "today" : "all");
  const [status, setStatus] = useState<string>("all");
  const [payment, setPayment] = useState<PaymentFilter>("all");
  const [orders, setOrders] = useState<Order[]>([]);
  const [stats, setStats] = useState<Stats>(emptyStats);
  const [loading, setLoading] = useState(true);
  const [actingId, setActingId] = useState<string | null>(null);
  const isPhone = useIsPhone();
  // "Late" deliveries are judged against the time the list was last loaded.
  const [now, setNow] = useState(() => Date.now());

  async function load() {
    setLoading(true);
    const params = new URLSearchParams();
    if (period !== "all") params.set("period", period);
    if (status !== "all") params.set("status", status);
    if (payment !== "all") params.set("payment", payment);
    const res = await fetch(`/api/orders?${params.toString()}`);
    const data = await res.json();
    setOrders(data.orders ?? []);
    setNow(Date.now());
    setStats(data.stats ?? emptyStats);
    setLoading(false);
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [period, status, payment]);

  async function setOrderStatus(id: string, next: OrderStatus) {
    setActingId(id);
    const res = await fetch(`/api/orders/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: next }),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      window.alert(data.error ?? "Xatolik yuz berdi");
    }
    setActingId(null);
    load();
  }

  const periodOptions: [Period, string][] =
    variant === "orders"
      ? [
          ["all", "Barchasi"],
          ["today", "Bugun"],
          ["week", "Hafta"],
          ["month", "Oy"],
        ]
      : [
          ["today", "Bugun"],
          ["week", "Hafta"],
          ["month", "Oy"],
          ["all", "Hammasi"],
        ];

  const emptyMessage = variant === "orders" ? "Buyurtmalar topilmadi" : "Yetkazib berishlar topilmadi";

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3 md:gap-4 xl:grid-cols-4">
        {variant === "orders" ? (
          <>
            <StatCard label="Jami" value={String(stats.total)} icon={Package} />
            <StatCard label="Yangi" value={String(stats.pending)} icon={Clock} />
            <StatCard label="Yetkazilayotgan" value={String(stats.outForDelivery)} icon={Truck} />
            <StatCard label="Yetkazilgan" value={String(stats.delivered)} icon={CheckCircle2} />
          </>
        ) : (
          <>
            <StatCard label="Jami" value={String(stats.total)} icon={Package} />
            <StatCard label="Kutilmoqda" value={String(stats.awaitingDelivery)} icon={Clock} />
            <StatCard label="Yetkazildi" value={String(stats.delivered)} icon={CheckCircle2} />
            <StatCard label="Muvaffaqiyatsiz" value={String(stats.failed)} icon={XCircle} deltaTone="danger" />
          </>
        )}
      </div>

      <Card className="max-md:-mx-4 max-md:rounded-none max-md:border-x-0 max-md:bg-transparent max-md:p-0 max-md:shadow-none md:p-4">
        <div className="flex flex-wrap items-center gap-2">
          <div className="no-scrollbar flex gap-2 max-md:-mx-0 max-md:w-full max-md:overflow-x-auto max-md:px-4 md:contents">
            {periodOptions.map(([key, label]) => (
              <button
                key={key}
                onClick={() => setPeriod(key)}
                aria-pressed={period === key}
                className={cn(
                  "tap shrink-0 rounded-full border border-border font-medium text-muted",
                  "h-9 px-3.5 text-sm md:h-auto md:px-3 md:py-1.5 md:text-xs",
                  period === key &&
                    "border-accent bg-accent-soft text-accent max-md:border-foreground max-md:bg-foreground max-md:text-background"
                )}
              >
                {label}
              </button>
            ))}
          </div>

          {variant === "orders" && (
            <>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                aria-label="Status"
                className="h-11 flex-1 rounded-lg border border-border bg-background px-2 text-xs outline-none focus:border-accent max-md:mx-0 max-md:ml-4 md:ml-auto md:h-9 md:flex-none"
              >
                <option value="all">Barcha status</option>
                {(Object.keys(STATUS_LABEL) as OrderStatus[]).map((s) => (
                  <option key={s} value={s}>
                    {STATUS_LABEL[s]}
                  </option>
                ))}
              </select>
              <select
                value={payment}
                onChange={(e) => setPayment(e.target.value as PaymentFilter)}
                aria-label="To'lov usuli"
                className="h-11 flex-1 rounded-lg border border-border bg-background px-2 text-xs outline-none focus:border-accent max-md:mr-4 md:h-9 md:flex-none"
              >
                <option value="all">Barcha to&apos;lov</option>
                <option value="CASH">Naqd</option>
                <option value="CARD">Karta</option>
              </select>
            </>
          )}
        </div>

        <div className="mt-4 overflow-x-auto max-md:px-4">
          {loading ? (
            <div className="flex justify-center py-16">
              <Loader2 className="animate-spin text-accent" size={24} />
            </div>
          ) : orders.length === 0 ? (
            <p className="py-16 text-center text-sm text-muted">{emptyMessage}</p>
          ) : isPhone ? (
            <ul className="flex flex-col gap-3">
              {orders.map((o) => (
                <OrderCard key={o.id} o={o} now={now} acting={actingId === o.id} onAct={(next) => setOrderStatus(o.id, next)} />
              ))}
            </ul>
          ) : (
            <table className="w-full min-w-[720px] border-collapse text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs uppercase text-muted">
                  <th className="py-2 pr-3 font-medium">#ID</th>
                  <th className="py-2 pr-3 font-medium">Mijoz</th>
                  <th className="py-2 pr-3 font-medium">Manzil</th>
                  <th className="py-2 pr-3 font-medium">Summa</th>
                  <th className="py-2 pr-3 font-medium">To&apos;lov</th>
                  <th className="py-2 pr-3 font-medium">Status</th>
                  <th className="py-2 pr-3 font-medium">Yetkazish sanasi</th>
                  <th className="py-2 pr-3 font-medium">Sana</th>
                  <th className="py-2 pr-3 font-medium text-right">Amallar</th>
                </tr>
              </thead>
              <tbody>
                {orders.map((o) => (
                  <tr key={o.id} className="border-b border-border/60 last:border-0">
                    <td className="py-2.5 pr-3 font-mono text-xs text-muted">#{o.number}</td>
                    <td className="py-2.5 pr-3">
                      <div className="flex items-center gap-1.5">
                        <p className="font-medium">{o.customerName}</p>
                        {o.source === "POS" && (
                          <Badge tone="info" className="shrink-0">
                            Do&apos;kondan
                          </Badge>
                        )}
                      </div>
                      <p className="flex items-center gap-1 text-xs text-muted">
                        <Phone size={11} /> {o.customerPhone}
                      </p>
                      {o.extraPhone && (
                        <p className="flex items-center gap-1 text-xs text-muted">
                          <Phone size={11} /> {o.extraPhone} <span className="opacity-70">(qo&apos;shimcha)</span>
                        </p>
                      )}
                    </td>
                    <td className="max-w-[180px] py-2.5 pr-3 text-xs text-muted">
                      {o.customerAddress ? (
                        <span className="flex items-start gap-1">
                          <MapPin size={11} className="mt-0.5 shrink-0" /> {o.customerAddress}
                        </span>
                      ) : o.customerLat == null || o.customerLng == null ? (
                        "—"
                      ) : null}
                      {o.customerLat != null && o.customerLng != null && (
                        <span className="mt-1 flex gap-2">
                          <a
                            href={yandexMapsUrl(o.customerLat, o.customerLng)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="font-medium text-accent hover:underline"
                          >
                            Yandex
                          </a>
                          <a
                            href={googleMapsUrl(o.customerLat, o.customerLng)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="font-medium text-accent hover:underline"
                          >
                            Google
                          </a>
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 pr-3 font-semibold">{formatSom(o.total)}</td>
                    <td className="py-2.5 pr-3 text-xs text-muted">{PAYMENT_LABEL[o.paymentMethod] ?? o.paymentMethod}</td>
                    <td className="py-2.5 pr-3">
                      <Badge tone={STATUS_TONE[o.status]}>{STATUS_LABEL[o.status]}</Badge>
                    </td>
                    <td
                      className={cn(
                        "py-2.5 pr-3 text-xs",
                        o.deliveryDate &&
                          ["PENDING", "CONFIRMED", "OUT_FOR_DELIVERY"].includes(o.status) &&
                          new Date(o.deliveryDate).getTime() < now
                          ? "font-semibold text-danger"
                          : "text-muted"
                      )}
                    >
                      {o.deliveryDate ? formatDateTime(o.deliveryDate) : "—"}
                    </td>
                    <td className="py-2.5 pr-3 text-xs text-muted">{formatDateTime(o.createdAt)}</td>
                    <td className="py-2.5 pr-3">
                      <div className="flex justify-end gap-1.5">
                        <OrderActions
                          status={o.status}
                          disabled={actingId === o.id}
                          onAct={(next) => setOrderStatus(o.id, next)}
                        />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </Card>
    </div>
  );
}

function OrderActions({
  status,
  disabled,
  onAct,
}: {
  status: OrderStatus;
  disabled: boolean;
  onAct: (next: OrderStatus) => void;
}) {
  if (status === "PENDING") {
    return (
      <>
        <Button size="sm" disabled={disabled} onClick={() => onAct("CONFIRMED")}>
          Tasdiqlash
        </Button>
        <Button size="sm" variant="secondary" disabled={disabled} onClick={() => onAct("CANCELED")}>
          Bekor qilish
        </Button>
      </>
    );
  }
  if (status === "CONFIRMED") {
    return (
      <>
        <Button size="sm" disabled={disabled} onClick={() => onAct("OUT_FOR_DELIVERY")}>
          Yetkazishga chiqarish
        </Button>
        <Button size="sm" variant="secondary" disabled={disabled} onClick={() => onAct("CANCELED")}>
          Bekor qilish
        </Button>
      </>
    );
  }
  if (status === "OUT_FOR_DELIVERY") {
    return (
      <>
        <Button size="sm" disabled={disabled} onClick={() => onAct("DELIVERED")}>
          Yetkazildi
        </Button>
        <Button size="sm" variant="secondary" disabled={disabled} onClick={() => onAct("FAILED")}>
          Muvaffaqiyatsiz
        </Button>
      </>
    );
  }
  return null;
}

/** Phone card for one order or delivery: who, where, what, how much, and the next step as full-width buttons. */
function OrderCard({
  o,
  now,
  acting,
  onAct,
}: {
  o: Order;
  now: number;
  acting: boolean;
  onAct: (next: OrderStatus) => void;
}) {
  const late =
    !!o.deliveryDate &&
    ["PENDING", "CONFIRMED", "OUT_FOR_DELIVERY"].includes(o.status) &&
    new Date(o.deliveryDate).getTime() < now;
  const tel = (phone: string) => `tel:${phone.replace(/[^\d+]/g, "")}`;
  const hasMap = o.customerLat != null && o.customerLng != null;

  return (
    <li className="rounded-2xl border border-border bg-surface p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-1.5 text-[15px] font-semibold">
            <span className="truncate">{o.customerName}</span>
            {o.source === "POS" && <Badge tone="info">Do&apos;kondan</Badge>}
          </p>
          <p className="mt-0.5 text-xs text-muted">
            #{o.number} · {formatDateTime(o.createdAt)}
          </p>
        </div>
        <Badge tone={STATUS_TONE[o.status]} className="shrink-0">
          {STATUS_LABEL[o.status]}
        </Badge>
      </div>

      {o.items.length > 0 && (
        <p className="mt-2 line-clamp-2 text-sm text-muted">{o.items.map((i) => `${i.name} ×${i.qty}`).join(", ")}</p>
      )}

      <div className="mt-3 flex items-end justify-between gap-3">
        <div className="min-w-0 text-sm">
          {o.deliveryDate && (
            <p className={cn("flex items-center gap-1.5", late ? "font-semibold text-danger" : "text-muted")}>
              <Truck size={14} className="shrink-0" />
              {formatDateTime(o.deliveryDate)}
              {late && " · kechikmoqda"}
            </p>
          )}
          {o.customerAddress && (
            <p className="mt-1 flex items-start gap-1.5 text-muted">
              <MapPin size={14} className="mt-0.5 shrink-0" />
              <span className="line-clamp-2">{o.customerAddress}</span>
            </p>
          )}
        </div>
        <div className="shrink-0 text-right">
          <p className="text-base font-bold tabular-nums">{formatSom(o.total)}</p>
          <p className="text-xs text-muted">{PAYMENT_LABEL[o.paymentMethod] ?? o.paymentMethod}</p>
        </div>
      </div>

      <div className="no-scrollbar -mx-1 mt-3 flex gap-2 overflow-x-auto px-1">
        <a
          href={tel(o.customerPhone)}
          className="tap flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-surface-muted px-3.5 text-sm font-medium"
        >
          <Phone size={15} /> {o.customerPhone}
        </a>
        {o.extraPhone && (
          <a
            href={tel(o.extraPhone)}
            className="tap flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-surface-muted px-3.5 text-sm font-medium"
          >
            <Phone size={15} /> {o.extraPhone}
          </a>
        )}
        {hasMap && (
          <>
            <a
              href={yandexMapsUrl(o.customerLat!, o.customerLng!)}
              target="_blank"
              rel="noopener noreferrer"
              className="tap flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-surface-muted px-3.5 text-sm font-medium text-accent"
            >
              <MapPin size={15} /> Yandex
            </a>
            <a
              href={googleMapsUrl(o.customerLat!, o.customerLng!)}
              target="_blank"
              rel="noopener noreferrer"
              className="tap flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-surface-muted px-3.5 text-sm font-medium text-accent"
            >
              <MapPin size={15} /> Google
            </a>
          </>
        )}
      </div>

      {["PENDING", "CONFIRMED", "OUT_FOR_DELIVERY"].includes(o.status) && (
        <div className="mt-3 flex gap-2 border-t border-border pt-3 [&>button]:h-11 [&>button]:flex-1">
          <OrderActions status={o.status} disabled={acting} onAct={onAct} />
        </div>
      )}
    </li>
  );
}
