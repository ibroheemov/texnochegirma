"use client";

import { useMemo, useState, type ReactNode } from "react";
import {
  AlertCircle,
  Banknote,
  BookOpen,
  Check,
  ChevronRight,
  Clock,
  CreditCard,
  Loader2,
  Minus,
  PauseCircle,
  Pencil,
  Plus,
  Search,
  Split,
  Truck,
  User,
  UserPlus,
  Wallet,
  X,
} from "lucide-react";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { Button } from "@/components/ui/Button";
import { ProductImage } from "@/components/ui/ProductImage";
import { formatSom } from "@/lib/format";
import { cn } from "@/lib/cn";
import { DeliveryDatePicker, DeliveryTimePicker } from "./DeliveryDateTimeFields";
import {
  cartUnitPrice,
  effectivePrice,
  type CartLine,
  type PaymentOption,
  type PosSale,
  type PriceAdjustment,
} from "./usePosSale";

const inputClass =
  "h-12 w-full rounded-xl border border-border bg-background px-3.5 text-base text-foreground outline-none placeholder:text-muted focus:border-accent";

/** Grouped list block, like a native settings screen. */
function Group({ title, action, children }: { title?: ReactNode; action?: ReactNode; children: ReactNode }) {
  return (
    <section>
      {(title || action) && (
        <div className="mb-2 flex items-end justify-between px-1">
          {title && <h3 className="text-[13px] font-semibold uppercase tracking-wide text-muted">{title}</h3>}
          {action}
        </div>
      )}
      <div className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-surface">{children}</div>
    </section>
  );
}

function Stepper({
  qty,
  max,
  onMinus,
  onPlus,
  size = "md",
  label,
}: {
  qty: number;
  max: number;
  onMinus: () => void;
  onPlus: () => void;
  size?: "md" | "lg";
  label: string;
}) {
  const btn = size === "lg" ? "h-12 w-12" : "h-10 w-10";
  return (
    <div className="ml-auto flex shrink-0 items-center gap-1" role="group" aria-label={`${label} miqdori`}>
      <button
        type="button"
        onClick={onMinus}
        aria-label="Kamaytirish"
        className={cn("tap flex items-center justify-center rounded-full bg-surface-muted text-foreground", btn)}
      >
        <Minus size={size === "lg" ? 20 : 16} />
      </button>
      <span className={cn("text-center font-semibold tabular-nums", size === "lg" ? "w-10 text-lg" : "w-7 text-[15px]")}>
        {qty}
      </span>
      <button
        type="button"
        onClick={onPlus}
        disabled={qty >= max}
        aria-label="Ko'paytirish"
        className={cn(
          "tap flex items-center justify-center rounded-full bg-accent text-accent-foreground disabled:opacity-40",
          btn
        )}
      >
        <Plus size={size === "lg" ? 20 : 16} />
      </button>
    </div>
  );
}

function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T;
  options: [T, string][];
  onChange: (value: T) => void;
  label: string;
}) {
  return (
    <div className="flex rounded-xl bg-surface-muted p-1" role="radiogroup" aria-label={label}>
      {options.map(([key, text]) => (
        <button
          key={key}
          type="button"
          role="radio"
          aria-checked={value === key}
          onClick={() => onChange(key)}
          className={cn(
            "tap h-10 flex-1 rounded-lg px-2 text-sm font-medium text-muted transition-colors",
            value === key && "bg-surface text-foreground shadow-sm"
          )}
        >
          {text}
        </button>
      ))}
    </div>
  );
}

function adjustmentLabel(adj: PriceAdjustment) {
  if (adj.direction === "set") return "Maxsus narx";
  const amount = adj.unit === "percent" ? `${adj.value}%` : formatSom(adj.value);
  return adj.direction === "discount" ? `−${amount}` : `+${amount}`;
}

function paymentIcon(option: PaymentOption, deferred: boolean) {
  if (option.kind === "custom") return deferred ? Clock : Wallet;
  return { CASH: Banknote, CARD: CreditCard, CREDIT: BookOpen, MIXED: Split }[option.method];
}

/**
 * Phone checkout: one full-screen sheet with the cart, customer, seller, discount, delivery and payment,
 * and a sticky pay button. Postponing, line price changes and the customer picker open as sheets on top.
 */
export function MobileCheckout({
  s,
  open,
  onClose,
  onSold,
}: {
  s: PosSale;
  open: boolean;
  onClose: () => void;
  onSold: () => void;
}) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [customerOpen, setCustomerOpen] = useState(false);
  const editing = editingId ? s.cart.find((l) => l.product.id === editingId) ?? null : null;

  async function pay() {
    if (await s.checkout()) onSold();
  }

  const customerLabel =
    s.customerMode === "new" && s.newCustomerName.trim()
      ? s.newCustomerName.trim()
      : s.selectedCustomer?.name ?? null;
  const customerSub =
    s.customerMode === "new" && s.newCustomerName.trim()
      ? "Yangi mijoz · sotuvda saqlanadi"
      : s.selectedCustomer?.phone ?? null;
  const sellerName = s.employees?.find((e) => e.id === s.employeeId)?.name ?? `Men (${s.currentUserName ?? "joriy"})`;

  return (
    <>
      <BottomSheet
        open={open}
        onClose={onClose}
        size="full"
        busy={s.submitting}
        title="Savatcha"
        description={s.cart.length ? `${s.totalQty} dona · ${s.cart.length} xil mahsulot` : undefined}
        bodyClassName="flex flex-col gap-6 bg-background pt-4"
        footer={
          <div className="flex flex-col gap-2.5">
            <div className="flex min-h-5 items-center justify-between gap-3">
              {s.error ? (
                <p className="flex min-w-0 items-center gap-1.5 text-sm text-danger" role="alert">
                  <AlertCircle size={15} className="shrink-0" />
                  <span className="line-clamp-2">{s.error}</span>
                </p>
              ) : s.blocker ? (
                <p className="flex min-w-0 items-center gap-1.5 text-sm text-muted">
                  <AlertCircle size={15} className="shrink-0" />
                  <span className="truncate">{s.blocker}</span>
                </p>
              ) : (
                <span />
              )}
              <button
                type="button"
                onClick={() => s.setPostponeOpen(true)}
                disabled={!s.cart.length || s.submitting}
                className="tap flex shrink-0 items-center gap-1.5 py-1 text-sm font-semibold text-accent disabled:opacity-40"
              >
                <PauseCircle size={16} />
                Kechiktirish
              </button>
            </div>
            <button
              type="button"
              onClick={() => void pay()}
              disabled={s.submitting || !!s.blocker}
              className="tap flex h-14 w-full items-center justify-between rounded-2xl bg-accent px-5 text-accent-foreground shadow-sm transition-opacity disabled:opacity-50"
            >
              <span className="flex items-center gap-2 text-base font-semibold">
                {s.submitting && <Loader2 size={18} className="animate-spin" />}
                To&apos;lov qilish
              </span>
              <span className="text-lg font-bold tabular-nums">{formatSom(s.total)}</span>
            </button>
          </div>
        }
      >
        {s.cart.length === 0 ? (
          <div className="flex flex-col items-center gap-3 py-16 text-center text-muted">
            <p className="text-base font-medium text-foreground">Savatcha bo&apos;sh</p>
            <p className="text-sm">Mahsulot qo&apos;shish uchun ro&apos;yxatdan tanlang</p>
            <Button variant="secondary" size="lg" onClick={onClose}>
              Mahsulotlarga qaytish
            </Button>
          </div>
        ) : (
          <>
            <Group
              title="Mahsulotlar"
              action={
                <button
                  type="button"
                  onClick={() => {
                    if (window.confirm("Savatdagi barcha mahsulotlar olib tashlansinmi?")) s.clearCart();
                  }}
                  className="tap text-sm font-medium text-danger"
                >
                  Tozalash
                </button>
              }
            >
              {s.cart.map((line) => (
                <CartRow key={line.product.id} s={s} line={line} onEdit={() => setEditingId(line.product.id)} />
              ))}
            </Group>

            <Group title="Mijoz va sotuvchi">
              <button
                type="button"
                onClick={() => setCustomerOpen(true)}
                className="tap flex min-h-[60px] w-full items-center gap-3 px-4 py-2 text-left"
              >
                <span
                  className={cn(
                    "flex h-10 w-10 shrink-0 items-center justify-center rounded-full",
                    customerLabel ? "bg-accent-soft text-accent" : "bg-danger-soft text-danger"
                  )}
                >
                  <User size={18} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-xs text-muted">
                    Mijoz <span className="text-danger">*</span>
                  </span>
                  <span className={cn("block truncate text-[15px] font-medium", !customerLabel && "text-muted")}>
                    {customerLabel ?? "Mijozni tanlang"}
                  </span>
                  {customerSub && <span className="block truncate text-xs text-muted">{customerSub}</span>}
                </span>
                <ChevronRight size={18} className="shrink-0 text-muted" />
              </button>
              {s.employees && s.employees.length > 0 && (
                // A native picker under a styled row: the phone's own wheel / list opens on tap.
                <label className="relative flex min-h-[60px] items-center gap-3 px-4 py-2">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-surface-muted text-foreground">
                    <UserPlus size={18} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-xs text-muted">Sotuvchi</span>
                    <span className="block truncate text-[15px] font-medium">{sellerName}</span>
                  </span>
                  <ChevronRight size={18} className="shrink-0 text-muted" />
                  <select
                    value={s.employeeId}
                    onChange={(e) => s.setEmployeeId(e.target.value)}
                    aria-label="Sotuvchi"
                    className="absolute inset-0 h-full w-full cursor-pointer appearance-none opacity-0"
                  >
                    <option value="">Men ({s.currentUserName ?? "joriy foydalanuvchi"})</option>
                    {s.employees.map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.name}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </Group>

            <Group title="Chegirma va yetkazish">
              <div className="flex flex-col gap-3 p-4">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[15px] font-medium">Umumiy chegirma</span>
                  {s.discountAmount > 0 && (
                    <span className="text-sm font-semibold text-danger">−{formatSom(s.discountAmount)}</span>
                  )}
                </div>
                <div className="flex gap-2">
                  <input
                    type="number"
                    inputMode="decimal"
                    min={0}
                    max={s.discountUnit === "percent" ? 100 : undefined}
                    value={s.discountValue || ""}
                    placeholder="0"
                    aria-label="Umumiy chegirma miqdori"
                    onChange={(e) => s.setDiscountValue(Math.max(0, Number(e.target.value) || 0))}
                    className={cn(inputClass, "flex-1 text-right")}
                  />
                  <div className="w-32 shrink-0">
                    <Segmented
                      label="Chegirma birligi"
                      value={s.discountUnit}
                      onChange={s.setDiscountUnit}
                      options={[
                        ["percent", "%"],
                        ["amount", "so'm"],
                      ]}
                    />
                  </div>
                </div>
              </div>
              <div className="flex flex-col">
                <button
                  type="button"
                  role="switch"
                  aria-checked={s.needsDelivery}
                  onClick={() => s.setNeedsDelivery(!s.needsDelivery)}
                  className="tap flex min-h-[60px] w-full items-center gap-3 px-4 text-left"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-surface-muted">
                    <Truck size={18} />
                  </span>
                  <span className="flex-1 text-[15px] font-medium">Yetkazib berish kerak</span>
                  <span
                    aria-hidden="true"
                    className={cn(
                      "relative block h-7 w-12 shrink-0 rounded-full transition-colors",
                      s.needsDelivery ? "bg-accent" : "bg-border"
                    )}
                  >
                    <span
                      className={cn(
                        "absolute left-0 top-0.5 h-6 w-6 rounded-full bg-white shadow transition-transform",
                        s.needsDelivery ? "translate-x-[22px]" : "translate-x-0.5"
                      )}
                    />
                  </span>
                </button>
                {s.needsDelivery && (
                  <div className="flex flex-col gap-3 px-4 pb-4">
                    <input
                      value={s.deliveryAddress}
                      onChange={(e) => s.setDeliveryAddress(e.target.value)}
                      placeholder="Manzil (ixtiyoriy)"
                      autoComplete="street-address"
                      className={inputClass}
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <div className="flex flex-col gap-1.5 text-xs font-medium text-muted">
                        Sana *
                        <DeliveryDatePicker value={s.deliveryDate} onChange={s.setDeliveryDate} min={s.today()} />
                      </div>
                      <div className="flex flex-col gap-1.5 text-xs font-medium text-muted">
                        Vaqt *
                        <DeliveryTimePicker value={s.deliveryTime} onChange={s.setDeliveryTime} />
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </Group>

            <section>
              <h3 className="mb-2 px-1 text-[13px] font-semibold uppercase tracking-wide text-muted">To&apos;lov usuli</h3>
              <div className="grid grid-cols-3 gap-2">
                {s.paymentOptions.map((option) => {
                  const isCustom = option.kind === "custom";
                  const label = isCustom ? option.name : option.label;
                  const deferred = isCustom && option.name in s.deferredPaymentMethods;
                  const Icon = paymentIcon(option, deferred);
                  const active = s.isPaymentActive(option);
                  return (
                    <button
                      key={isCustom ? `custom:${option.name}` : option.method}
                      type="button"
                      onClick={() => s.choosePayment(option)}
                      aria-pressed={active}
                      className={cn(
                        "tap flex h-[68px] flex-col items-center justify-center gap-1.5 rounded-2xl border bg-surface px-1 text-sm font-medium transition-colors",
                        active ? "border-accent bg-accent-soft text-accent" : "border-border text-foreground"
                      )}
                    >
                      <Icon size={20} />
                      <span className="max-w-full truncate">{label}</span>
                    </button>
                  );
                })}
              </div>

              {s.hasDeferredSelection && (
                <div className="mt-3 flex flex-col gap-3 rounded-2xl border border-border bg-surface p-4">
                  <p className="flex items-start gap-2 text-sm text-muted">
                    <Clock size={15} className="mt-0.5 shrink-0" />
                    Pul uchinchi tomondan keyinroq tushadi (Moliya → Ishonch/Yuksalish)
                  </p>
                  <div className="flex flex-col gap-1.5 text-xs font-medium text-muted">
                    Pul kelish sanasi *
                    <DeliveryDatePicker value={s.settlementDate} onChange={s.setSettlementDate} min={s.today()} />
                  </div>
                  <input
                    value={s.settlementNote}
                    onChange={(e) => s.setSettlementNote(e.target.value)}
                    placeholder="Izoh (ixtiyoriy)"
                    className={inputClass}
                  />
                </div>
              )}

              {s.needsDueDate && (
                <div className="mt-3 flex flex-col gap-1.5 rounded-2xl border border-border bg-surface p-4 text-xs font-medium text-muted">
                  Nasiya to&apos;lov muddati *
                  <DeliveryDatePicker value={s.dueDate} onChange={s.setDueDate} min={s.today()} />
                </div>
              )}

              {s.method === "MIXED" && !s.standaloneCustomMethod && (
                <button
                  type="button"
                  onClick={() => s.setMixedModalOpen(true)}
                  className="tap mt-3 flex w-full items-center gap-3 rounded-2xl border border-border bg-surface p-4 text-left"
                >
                  <span className="min-w-0 flex-1 text-sm">
                    {s.mixedEntered === s.total ? (
                      <span className="flex flex-wrap gap-x-3 gap-y-1 text-muted">
                        <span>
                          Naqd <strong className="text-foreground">{formatSom(s.mixedCash)}</strong>
                        </span>
                        <span>
                          Karta <strong className="text-foreground">{formatSom(s.mixedCard)}</strong>
                        </span>
                        <span>
                          Nasiya <strong className="text-foreground">{formatSom(s.mixedCredit)}</strong>
                        </span>
                        {s.customPaymentMethods.map((m) =>
                          s.mixedCustomAmounts[m] ? (
                            <span key={m}>
                              {m} <strong className="text-foreground">{formatSom(s.mixedCustomAmounts[m])}</strong>
                            </span>
                          ) : null
                        )}
                      </span>
                    ) : (
                      <span className="font-medium text-danger">Summalar taqsimlanmagan</span>
                    )}
                  </span>
                  <span className="shrink-0 text-sm font-semibold text-accent">O&apos;zgartirish</span>
                </button>
              )}
            </section>

            <Group>
              <div className="flex flex-col gap-2 p-4 text-[15px]">
                <div className="flex justify-between text-muted">
                  <span>Mahsulotlar ({s.totalQty} dona)</span>
                  <span className="tabular-nums">{formatSom(s.subtotal)}</span>
                </div>
                {s.discountAmount > 0 && (
                  <div className="flex justify-between text-muted">
                    <span>Chegirma</span>
                    <span className="tabular-nums text-danger">−{formatSom(s.discountAmount)}</span>
                  </div>
                )}
                <div className="flex justify-between border-t border-dashed border-border pt-2 text-lg font-bold">
                  <span>Jami</span>
                  <span className="tabular-nums text-accent">{formatSom(s.total)}</span>
                </div>
              </div>
            </Group>
          </>
        )}
      </BottomSheet>

      <LineEditSheet s={s} line={editing} onClose={() => setEditingId(null)} />
      <CustomerPickerSheet s={s} open={customerOpen} onClose={() => setCustomerOpen(false)} />
    </>
  );
}

function CartRow({ s, line, onEdit }: { s: PosSale; line: CartLine; onEdit: () => void }) {
  const unit = cartUnitPrice(line);
  return (
    <div className="flex gap-3 px-3 py-3">
      <button type="button" onClick={onEdit} className="tap shrink-0" aria-label={`${line.product.name}: narx va miqdor`}>
        <ProductImage src={line.product.imageUrl} name={line.product.name} className="h-14 w-14 rounded-xl text-sm" />
      </button>
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <button type="button" onClick={onEdit} className="tap min-w-0 text-left">
          <span className="line-clamp-2 text-sm font-medium leading-snug">{line.product.name}</span>
          <span className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs text-muted">
            <span className="whitespace-nowrap tabular-nums">{formatSom(unit)}</span>
            {line.adjustment && (
              <>
                <span className="whitespace-nowrap tabular-nums line-through">{formatSom(effectivePrice(line.product))}</span>
                <span className="rounded bg-accent-soft px-1 font-medium text-accent">{adjustmentLabel(line.adjustment)}</span>
              </>
            )}
            <span className="flex items-center gap-0.5 font-medium text-accent">
              <Pencil size={11} /> Narx
            </span>
          </span>
        </button>
        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
          <span className="whitespace-nowrap text-[15px] font-semibold tabular-nums">{formatSom(unit * line.qty)}</span>
          <Stepper
            qty={line.qty}
            max={line.product.stock}
            label={line.product.name}
            onMinus={() => s.changeQty(line.product.id, -1)}
            onPlus={() => s.changeQty(line.product.id, 1)}
          />
        </div>
      </div>
    </div>
  );
}

type PriceMode = "none" | PriceAdjustment["direction"];

/** One cart line: quantity and its price change (discount, markup or a custom price). */
function LineEditSheet({ s, line, onClose }: { s: PosSale; line: CartLine | null; onClose: () => void }) {
  if (!line) return null;
  const id = line.product.id;
  const base = effectivePrice(line.product);
  const adj = line.adjustment;
  const mode: PriceMode = adj ? adj.direction : "none";
  const unit = cartUnitPrice(line);

  function setMode(next: PriceMode) {
    if (next === "none") s.updatePriceAdjustment(id, null);
    else if (next === "set") s.updatePriceAdjustment(id, { direction: "set", unit: "amount", value: unit });
    else s.updatePriceAdjustment(id, { direction: next, unit: adj?.direction === next ? adj.unit : "percent", value: 0 });
  }

  return (
    <BottomSheet
      open
      onClose={onClose}
      title={line.product.name}
      description={`Asl narx: ${formatSom(base)} · Omborda ${line.product.stock} dona`}
      footer={
        <div className="flex gap-2">
          <Button
            variant="secondary"
            size="lg"
            className="text-danger"
            onClick={() => {
              s.removeLine(id);
              onClose();
            }}
          >
            O&apos;chirish
          </Button>
          <Button size="lg" className="flex-1" onClick={onClose}>
            Tayyor
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-5">
        <div className="flex items-center justify-between gap-3">
          <span className="text-[15px] font-medium">Miqdori</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => (line.qty > 1 ? s.changeQty(id, -1) : undefined)}
              disabled={line.qty <= 1}
              aria-label="Kamaytirish"
              className="tap flex h-12 w-12 items-center justify-center rounded-full bg-surface-muted disabled:opacity-40"
            >
              <Minus size={20} />
            </button>
            <input
              type="number"
              inputMode="numeric"
              min={1}
              max={line.product.stock}
              value={line.qty}
              aria-label="Miqdori"
              onChange={(e) => s.setQty(id, Number(e.target.value))}
              className="h-12 w-20 rounded-xl border border-border bg-background text-center text-lg font-semibold outline-none focus:border-accent"
            />
            <button
              type="button"
              onClick={() => s.changeQty(id, 1)}
              disabled={line.qty >= line.product.stock}
              aria-label="Ko'paytirish"
              className="tap flex h-12 w-12 items-center justify-center rounded-full bg-accent text-accent-foreground disabled:opacity-40"
            >
              <Plus size={20} />
            </button>
          </div>
        </div>

        <div className="flex flex-col gap-3">
          <span className="text-[15px] font-medium">Narx</span>
          <Segmented
            label="Narx o'zgarishi"
            value={mode}
            onChange={setMode}
            options={[
              ["none", "Asl"],
              ["discount", "Chegirma"],
              ["increase", "Ustama"],
              ["set", "Maxsus"],
            ]}
          />
          {adj && adj.direction !== "set" && (
            <>
              <div className="flex gap-2">
                <input
                  type="number"
                  inputMode="decimal"
                  min={0}
                  max={adj.direction === "discount" && adj.unit === "percent" ? 100 : undefined}
                  value={adj.value || ""}
                  placeholder="0"
                  aria-label={adj.direction === "discount" ? "Chegirma miqdori" : "Ustama miqdori"}
                  onChange={(e) => s.updatePriceAdjustment(id, { ...adj, value: Math.max(0, Number(e.target.value) || 0) })}
                  className={cn(inputClass, "flex-1 text-right")}
                />
                <div className="w-32 shrink-0">
                  <Segmented
                    label="Birligi"
                    value={adj.unit}
                    onChange={(u) => s.updatePriceAdjustment(id, { ...adj, unit: u, value: 0 })}
                    options={[
                      ["percent", "%"],
                      ["amount", "so'm"],
                    ]}
                  />
                </div>
              </div>
              {adj.unit === "percent" && (
                <div className="flex gap-2">
                  {[5, 10, 15, 20].map((pct) => (
                    <button
                      key={pct}
                      type="button"
                      onClick={() => s.updatePriceAdjustment(id, { ...adj, value: pct })}
                      className={cn(
                        "tap h-10 flex-1 rounded-full border text-sm font-medium",
                        adj.value === pct ? "border-accent bg-accent-soft text-accent" : "border-border"
                      )}
                    >
                      {pct}%
                    </button>
                  ))}
                </div>
              )}
            </>
          )}
          {adj?.direction === "set" && (
            <input
              type="number"
              inputMode="numeric"
              min={0}
              value={adj.value || ""}
              placeholder="0"
              aria-label="Maxsus narx"
              onChange={(e) => s.updatePriceAdjustment(id, { ...adj, value: Math.max(0, Number(e.target.value) || 0) })}
              className={cn(inputClass, "text-right text-lg font-semibold")}
            />
          )}
        </div>

        <div className="flex flex-col gap-1.5 rounded-2xl bg-surface-muted p-4 text-[15px]">
          <div className="flex justify-between">
            <span className="text-muted">Bir dona narxi</span>
            <span className="font-semibold tabular-nums">{formatSom(unit)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted">Jami ({line.qty} dona)</span>
            <span className="font-bold tabular-nums text-accent">{formatSom(unit * line.qty)}</span>
          </div>
        </div>
      </div>
    </BottomSheet>
  );
}

/** Full-screen customer picker: search the list, or enter a new customer (saved together with the sale). */
function CustomerPickerSheet({ s, open, onClose }: { s: PosSale; open: boolean; onClose: () => void }) {
  const [tab, setTab] = useState<"existing" | "new">("existing");
  const [search, setSearch] = useState("");

  const results = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = q
      ? s.customers.filter((c) => c.name.toLowerCase().includes(q) || c.phone?.toLowerCase().includes(q))
      : s.customers;
    return list.slice(0, 60);
  }, [s.customers, search]);

  function pick(id: string) {
    s.setCustomerMode("existing");
    s.setCustomerId(id);
    s.setCustomerSearch("");
    setSearch("");
    onClose();
  }

  function startNew() {
    const q = search.trim();
    if (q && !s.newCustomerName && !s.newCustomerPhone) {
      if (/^[+\d\s()-]+$/.test(q)) s.setNewCustomerPhone(q);
      else s.setNewCustomerName(q);
    }
    setTab("new");
  }

  function confirmNew() {
    s.setCustomerMode("new");
    s.setCustomerId("");
    onClose();
  }

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      size="full"
      title="Mijoz"
      bodyClassName="flex flex-col gap-4 pt-1"
      footer={
        tab === "new" ? (
          <Button size="lg" className="w-full" disabled={!s.newCustomerName.trim()} onClick={confirmNew}>
            <Check size={18} />
            Shu mijozni tanlash
          </Button>
        ) : undefined
      }
    >
      <Segmented
        label="Mijoz turi"
        value={tab}
        onChange={setTab}
        options={[
          ["existing", "Ro'yxatdan"],
          ["new", "Yangi mijoz"],
        ]}
      />

      {tab === "existing" ? (
        <>
          <div className="relative">
            <Search size={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Ism yoki telefon raqami"
              enterKeyHint="search"
              className={cn(inputClass, "pl-11")}
            />
          </div>
          {s.selectedCustomer && s.customerMode === "existing" && (
            <div className="flex items-center justify-between gap-3 rounded-xl bg-accent-soft px-4 py-3 text-sm">
              <span className="min-w-0 truncate">
                Tanlangan: <strong>{s.selectedCustomer.name}</strong>
              </span>
              <button
                type="button"
                onClick={() => s.setCustomerId("")}
                className="tap flex shrink-0 items-center gap-1 font-medium text-danger"
              >
                <X size={15} /> Olib tashlash
              </button>
            </div>
          )}
          {results.length === 0 ? (
            <div className="flex flex-col items-center gap-3 py-10 text-center text-muted">
              <p className="text-sm">Mijoz topilmadi</p>
              <Button variant="secondary" size="lg" onClick={startNew}>
                <UserPlus size={18} />
                {search.trim() ? `"${search.trim()}" ni qo'shish` : "Yangi mijoz qo'shish"}
              </Button>
            </div>
          ) : (
            <ul className="-mx-5 flex flex-col">
              {results.map((c) => {
                const selected = s.customerMode === "existing" && s.customerId === c.id;
                return (
                  <li key={c.id}>
                    <button
                      type="button"
                      onClick={() => pick(c.id)}
                      className="tap flex min-h-[60px] w-full items-center gap-3 px-5 py-2 text-left active:bg-surface-muted"
                    >
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-surface-muted text-sm font-semibold">
                        {c.name.slice(0, 1).toUpperCase()}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[15px] font-medium">{c.name}</span>
                        {(c.phone || c.address) && (
                          <span className="block truncate text-xs text-muted">
                            {[c.phone, c.address].filter(Boolean).join(" · ")}
                          </span>
                        )}
                      </span>
                      {selected && <Check size={20} className="shrink-0 text-accent" />}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      ) : (
        <div className="flex flex-col gap-3">
          <label className="flex flex-col gap-1.5 text-sm font-medium text-muted">
            Ism familiya *
            <input
              value={s.newCustomerName}
              onChange={(e) => s.setNewCustomerName(e.target.value)}
              autoComplete="name"
              enterKeyHint="next"
              className={inputClass}
            />
          </label>
          <label className="flex flex-col gap-1.5 text-sm font-medium text-muted">
            Telefon raqami
            <input
              type="tel"
              inputMode="tel"
              value={s.newCustomerPhone}
              onChange={(e) => s.setNewCustomerPhone(e.target.value)}
              autoComplete="tel"
              placeholder="+998"
              enterKeyHint="next"
              className={inputClass}
            />
          </label>
          <label className="flex flex-col gap-1.5 text-sm font-medium text-muted">
            MFY (Manzil)
            <input
              value={s.newCustomerAddress}
              onChange={(e) => s.setNewCustomerAddress(e.target.value)}
              autoComplete="street-address"
              enterKeyHint="next"
              className={inputClass}
            />
          </label>
          <label className="flex flex-col gap-1.5 text-sm font-medium text-muted">
            Izoh
            <input
              value={s.newCustomerNote}
              onChange={(e) => s.setNewCustomerNote(e.target.value)}
              enterKeyHint="done"
              className={inputClass}
            />
          </label>
          <p className="text-xs text-muted">Mijoz sotuv yakunlanganda saqlanadi.</p>
        </div>
      )}
    </BottomSheet>
  );
}
