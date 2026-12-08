"use client";

import type { Category } from "@prisma/client";
import { Search, Plus, Minus, Trash2, ScanBarcode, Loader2, CheckCircle2, X, Printer, Clock, PauseCircle } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ProductImage } from "@/components/ui/ProductImage";
import { formatSom } from "@/lib/format";
import { productImages } from "@/lib/productImages";
import { cn } from "@/lib/cn";
import { DeliveryDatePicker, DeliveryTimePicker } from "./DeliveryDateTimeFields";
import { formatDraftNumber } from "@/lib/saleDrafts";
import {
  STATUS_FILTERS,
  cartUnitPrice,
  effectivePrice,
  type PosSale,
  type PriceAdjustment,
  type ProductWithCategory,
} from "./usePosSale";

function stockBadge(p: ProductWithCategory) {
  if (p.stock <= 0) return <Badge tone="danger">Tugagan</Badge>;
  if (p.stock <= p.lowStockAt) return <Badge tone="warning">Kam qoldi · {p.stock}</Badge>;
  return <Badge tone="accent">{p.stock} dona</Badge>;
}

/** Tablet and desktop Kassa: product grid with the cart column beside it (below it under xl). */
export function PosDesktop({ s, categories }: { s: PosSale; categories: Category[] }) {
  const activeDraft = s.activeDraftId ? s.drafts.find((d) => d.id === s.activeDraftId) : null;

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1fr_380px]">
      <Card className="p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
            <input
              value={s.query}
              onChange={(e) => s.setQuery(e.target.value)}
              placeholder="Nomi yoki shtrix kod bo'yicha qidirish..."
              className="h-10 w-full rounded-lg border border-border bg-background pl-9 pr-3 text-sm outline-none focus:border-accent"
            />
          </div>
          <button
            onClick={() => s.setScannerOpen(true)}
            className="flex h-10 items-center justify-center gap-2 rounded-lg border border-border bg-surface-muted px-4 text-sm font-medium text-foreground hover:border-accent hover:text-accent"
          >
            <ScanBarcode size={16} />
            Skaner
          </button>
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          {STATUS_FILTERS.map(([key, label]) => (
            <button
              key={key}
              onClick={() => s.setStatus(key)}
              className={cn(
                "rounded-full border border-border px-3 py-1.5 text-xs font-medium text-muted",
                s.status === key && "border-accent bg-accent-soft text-accent"
              )}
            >
              {label}
            </button>
          ))}
          <span className="mx-1 w-px self-stretch bg-border" />
          {/* A select instead of one chip per category: a long category list used to fill the whole screen. */}
          <select
            value={s.categoryId ?? ""}
            onChange={(e) => s.setCategoryId(e.target.value || undefined)}
            aria-label="Kategoriya"
            className={cn(
              "h-[30px] max-w-[220px] rounded-full border border-border bg-background px-3 text-xs font-medium text-muted outline-none focus:border-accent",
              s.categoryId && "bg-accent-soft text-accent"
            )}
          >
            <option value="">Barcha kategoriyalar</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        <div className="relative mt-4">
          {s.loading && (
            <div className="absolute inset-0 z-10 flex items-center justify-center rounded-lg bg-surface/60 backdrop-blur-sm">
              <Loader2 className="animate-spin text-accent" size={24} />
            </div>
          )}
          {s.products.length === 0 && !s.loading ? (
            <div className="flex flex-col items-center gap-2 py-16 text-center text-muted">
              <Search size={28} />
              <p className="text-sm">Hech narsa topilmadi</p>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {s.sortedProducts.map((p) => (
                <div
                  key={p.id}
                  className={cn(
                    "flex flex-col items-start gap-2 rounded-xl border border-border bg-surface p-3 text-left",
                    p.stock <= 0 && "opacity-50"
                  )}
                >
                  <button
                    type="button"
                    onClick={() => {
                      if (!productImages(p).length) return;
                      s.setLightboxProduct(p);
                      s.setLightboxIndex(0);
                    }}
                    className={cn("w-full", productImages(p).length ? "cursor-zoom-in" : "cursor-default")}
                    aria-label={productImages(p).length ? `${p.name} rasmini kattalashtirish` : undefined}
                  >
                    <ProductImage src={p.imageUrl} name={p.name} className="aspect-square w-full rounded-lg text-xl" />
                  </button>
                  <div className="flex w-full items-start justify-between gap-1">
                    <span className="line-clamp-2 text-sm font-semibold leading-snug">{p.name}</span>
                    <button
                      type="button"
                      onClick={() => s.addToCart(p)}
                      disabled={p.stock <= 0}
                      className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent transition-colors hover:bg-accent hover:text-accent-foreground disabled:cursor-not-allowed disabled:opacity-50"
                      aria-label={`${p.name} savatchaga qo'shish`}
                    >
                      <Plus size={14} />
                    </button>
                  </div>
                  <span className="text-xs text-muted">{p.sku}</span>
                  <div className="flex flex-wrap items-center gap-1">
                    {stockBadge(p)}
                    {p.onSale && p.salePrice && <Badge tone="danger">Chegirma</Badge>}
                  </div>
                  {p.onSale && p.salePrice ? (
                    <div className="flex items-center gap-1.5">
                      <span className="text-sm font-bold text-danger">{formatSom(p.salePrice)}</span>
                      <span className="text-xs text-muted line-through">{formatSom(p.price)}</span>
                    </div>
                  ) : (
                    <span className="text-sm font-bold text-foreground">{formatSom(p.price)}</span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </Card>

      <Card className="flex h-fit flex-col p-4 xl:sticky xl:top-20">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold">
            Savatcha
            {activeDraft && (
              <span className="ml-2 text-xs font-medium text-muted">#{formatDraftNumber(activeDraft.number)}</span>
            )}
          </h2>
          <button
            type="button"
            onClick={() => s.setDraftsOpen(true)}
            className="flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-muted hover:bg-surface-muted hover:text-accent"
          >
            <Clock size={13} />
            Kechiktirilganlar
            {s.waitingDrafts.length > 0 && (
              <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-accent px-1 text-[10px] font-bold text-accent-foreground">
                {s.waitingDrafts.length}
              </span>
            )}
          </button>
        </div>
        {s.cart.length === 0 ? (
          <p className="mt-6 text-center text-sm text-muted">Mahsulot qo&apos;shish uchun ro&apos;yxatdan tanlang</p>
        ) : (
          <div className="mt-3 flex max-h-96 flex-col gap-2 overflow-y-auto pr-1">
            {s.cart.map((l) => (
              <div key={l.product.id} className="rounded-lg bg-surface-muted p-2">
                <div className="flex items-center gap-2">
                  <ProductImage src={l.product.imageUrl} name={l.product.name} className="h-9 w-9 shrink-0 rounded-md text-xs" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{l.product.name}</p>
                    <p className="text-xs text-muted">
                      {formatSom(cartUnitPrice(l))}
                      {l.adjustment && <span className="ml-1 line-through">{formatSom(effectivePrice(l.product))}</span>}
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => s.changeQty(l.product.id, -1)}
                      className="flex h-6 w-6 items-center justify-center rounded-full bg-surface text-foreground"
                    >
                      <Minus size={12} />
                    </button>
                    <span className="w-5 text-center text-sm font-semibold">{l.qty}</span>
                    <button
                      onClick={() => s.changeQty(l.product.id, 1)}
                      className="flex h-6 w-6 items-center justify-center rounded-full bg-surface text-foreground"
                    >
                      <Plus size={12} />
                    </button>
                  </div>
                  <button onClick={() => s.removeLine(l.product.id)} className="text-muted hover:text-danger">
                    <Trash2 size={14} />
                  </button>
                </div>
                {l.adjustment ? (
                  <div className="mt-2 flex items-center gap-1.5">
                    <select
                      aria-label={`${l.product.name} narx o'zgarishi`}
                      value={l.adjustment.direction}
                      onChange={(e) =>
                        s.updatePriceAdjustment(l.product.id, {
                          unit: e.target.value === "set" ? "amount" : "percent",
                          direction: e.target.value as PriceAdjustment["direction"],
                          value: e.target.value === "set" ? cartUnitPrice(l) : 0,
                        })
                      }
                      className="h-8 min-w-0 flex-1 rounded-md border border-border bg-background px-1.5 text-xs"
                    >
                      <option value="discount">Chegirma</option>
                      <option value="increase">Ustama</option>
                      <option value="set">Maxsus narx</option>
                    </select>
                    {l.adjustment.direction !== "set" && (
                      <select
                        aria-label={`${l.product.name} o'zgarish birligi`}
                        value={l.adjustment.unit}
                        onChange={(e) =>
                          s.updatePriceAdjustment(l.product.id, {
                            ...l.adjustment!,
                            unit: e.target.value as PriceAdjustment["unit"],
                          })
                        }
                        className="h-8 rounded-md border border-border bg-background px-1.5 text-xs"
                      >
                        <option value="percent">%</option>
                        <option value="amount">UZS</option>
                      </select>
                    )}
                    <input
                      aria-label={`${l.product.name} ${l.adjustment.direction === "set" ? "maxsus narxi" : l.adjustment.direction === "discount" ? "chegirma" : "ustama"} miqdori`}
                      type="number"
                      min="0"
                      max={l.adjustment.direction === "discount" && l.adjustment.unit === "percent" ? 100 : undefined}
                      step={l.adjustment.unit === "percent" ? "0.1" : "1000"}
                      value={l.adjustment.value}
                      onChange={(e) =>
                        s.updatePriceAdjustment(l.product.id, {
                          ...l.adjustment!,
                          value: Math.max(0, Number(e.target.value) || 0),
                        })
                      }
                      className="h-8 w-24 rounded-md border border-border bg-background px-2 text-right text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => s.updatePriceAdjustment(l.product.id, null)}
                      className="px-1 text-xs text-muted hover:text-danger"
                    >
                      Bekor
                    </button>
                  </div>
                ) : (
                  <div className="mt-1.5 flex gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        s.updatePriceAdjustment(l.product.id, {
                          direction: "set",
                          unit: "amount",
                          value: effectivePrice(l.product),
                        })
                      }
                      className="text-xs font-medium text-accent hover:underline"
                    >
                      Narx
                    </button>
                    <button
                      type="button"
                      onClick={() => s.updatePriceAdjustment(l.product.id, { direction: "discount", unit: "percent", value: 0 })}
                      className="text-xs font-medium text-accent hover:underline"
                    >
                      Chegirma
                    </button>
                    <button
                      type="button"
                      onClick={() => s.updatePriceAdjustment(l.product.id, { direction: "increase", unit: "percent", value: 0 })}
                      className="text-xs font-medium text-accent hover:underline"
                    >
                      Ustama
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        <div className="mt-4 flex items-center justify-between border-t border-dashed border-border pt-3 text-sm">
          <span className="text-muted">Jami mahsulot</span>
          <span className="font-semibold">{s.totalQty} dona</span>
        </div>
        {/* Whole-order discount, on top of any per-line price changes. */}
        <div className="flex items-center justify-between gap-2 pt-2 text-sm">
          <span className="text-muted">Umumiy chegirma</span>
          <div className="flex items-center gap-1.5">
            <input
              type="number"
              min={0}
              max={s.discountUnit === "percent" ? 100 : undefined}
              inputMode="decimal"
              aria-label="Umumiy chegirma miqdori"
              value={s.discountValue || ""}
              placeholder="0"
              onChange={(e) => s.setDiscountValue(Math.max(0, Number(e.target.value) || 0))}
              className="h-8 w-24 rounded-md border border-border bg-background px-2 text-right text-xs outline-none focus:border-accent"
            />
            <div className="flex rounded-md border border-border p-0.5" role="radiogroup" aria-label="Chegirma birligi">
              {(["percent", "amount"] as const).map((unit) => (
                <button
                  key={unit}
                  type="button"
                  role="radio"
                  aria-checked={s.discountUnit === unit}
                  onClick={() => s.setDiscountUnit(unit)}
                  className={cn(
                    "rounded px-2 py-0.5 text-xs font-medium text-muted",
                    s.discountUnit === unit && "bg-accent-soft text-accent"
                  )}
                >
                  {unit === "percent" ? "%" : "UZS"}
                </button>
              ))}
            </div>
          </div>
        </div>
        {s.discountAmount > 0 && (
          <div className="flex items-center justify-between pt-1 text-xs text-muted">
            <span>Chegirmagacha {formatSom(s.subtotal)}</span>
            <span className="font-medium text-danger">−{formatSom(s.discountAmount)}</span>
          </div>
        )}
        <div className="flex items-center justify-between pt-1 text-base">
          <span className="font-semibold">JAMI</span>
          <span className="font-bold text-accent">{formatSom(s.total)}</span>
        </div>

        {s.employees && s.employees.length > 0 && (
          <div className="mt-4 flex flex-col gap-1">
            <label className="text-xs font-medium text-muted">Sotuvchi</label>
            <select
              value={s.employeeId}
              onChange={(e) => s.setEmployeeId(e.target.value)}
              className="h-9 rounded-lg border border-border bg-background px-2 text-sm outline-none focus:border-accent"
            >
              <option value="">Men ({s.currentUserName ?? "joriy foydalanuvchi"})</option>
              {s.employees.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name}
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="mt-4 flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <label className="text-xs font-medium text-muted">
              Mijoz ma&apos;lumotlari <span className="text-danger">*</span>
            </label>
            <div className="flex gap-1">
              <button
                type="button"
                onClick={() => s.setCustomerMode("existing")}
                className={cn(
                  "rounded-md px-2 py-1 text-xs font-medium text-muted",
                  s.customerMode === "existing" && "bg-accent-soft text-accent"
                )}
              >
                Ro&apos;yxatdan
              </button>
              <button
                type="button"
                onClick={() => s.setCustomerMode("new")}
                className={cn(
                  "rounded-md px-2 py-1 text-xs font-medium text-muted",
                  s.customerMode === "new" && "bg-accent-soft text-accent"
                )}
              >
                Yangi mijoz
              </button>
            </div>
          </div>
          {s.customerMode === "existing" ? (
            <div className="relative">
              <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
              <input
                value={s.selectedCustomer ? s.selectedCustomer.name : s.customerSearch}
                onChange={(e) => {
                  s.setCustomerId("");
                  s.setCustomerSearch(e.target.value);
                  s.setCustomerDropdownOpen(true);
                }}
                onFocus={() => {
                  s.setCustomerId("");
                  s.setCustomerDropdownOpen(true);
                }}
                onBlur={() => setTimeout(() => s.setCustomerDropdownOpen(false), 150)}
                placeholder="Mijoz qidirish (ism, telefon)..."
                className="h-10 w-full rounded-lg border border-border bg-background pl-8 pr-8 text-sm outline-none focus:border-accent"
              />
              {s.selectedCustomer && (
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    s.setCustomerId("");
                    s.setCustomerSearch("");
                  }}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-muted hover:text-danger"
                >
                  <X size={14} />
                </button>
              )}
              {s.customerDropdownOpen && !s.selectedCustomer && (
                <div className="absolute z-20 mt-1 max-h-48 w-full overflow-y-auto rounded-lg border border-border bg-surface shadow-lg">
                  {s.filteredCustomers.length === 0 ? (
                    <p className="px-3 py-2 text-xs text-muted">Mijoz topilmadi</p>
                  ) : (
                    s.filteredCustomers.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => {
                          s.setCustomerId(c.id);
                          s.setCustomerSearch("");
                          s.setCustomerDropdownOpen(false);
                        }}
                        className="flex w-full flex-col items-start px-3 py-2 text-left text-sm hover:bg-surface-muted"
                      >
                        <span className="font-medium">{c.name}</span>
                        {c.phone && <span className="text-xs text-muted">{c.phone}</span>}
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>
          ) : (
            <div className="flex flex-col gap-1.5">
              <input
                value={s.newCustomerName}
                onChange={(e) => s.setNewCustomerName(e.target.value)}
                placeholder="Ism familiya"
                className="h-10 rounded-lg border border-border bg-background px-3 text-sm outline-none focus:border-accent"
              />
              <input
                value={s.newCustomerPhone}
                onChange={(e) => s.setNewCustomerPhone(e.target.value)}
                placeholder="Telefon raqami (ixtiyoriy)"
                className="h-10 rounded-lg border border-border bg-background px-3 text-sm outline-none focus:border-accent"
              />
              <input
                value={s.newCustomerAddress}
                onChange={(e) => s.setNewCustomerAddress(e.target.value)}
                placeholder="MFY (Manzil)"
                className="h-10 rounded-lg border border-border bg-background px-3 text-sm outline-none focus:border-accent"
              />
              <input
                value={s.newCustomerNote}
                onChange={(e) => s.setNewCustomerNote(e.target.value)}
                placeholder="Izoh (ixtiyoriy)"
                className="h-10 rounded-lg border border-border bg-background px-3 text-sm outline-none focus:border-accent"
              />
            </div>
          )}
        </div>

        <div className="mt-3 flex flex-col gap-1.5">
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={s.needsDelivery}
              onChange={(e) => s.setNeedsDelivery(e.target.checked)}
              className="h-4 w-4 accent-[var(--accent)]"
            />
            Yetkazib berish kerak
          </label>
          {s.needsDelivery && (
            <>
              <input
                value={s.deliveryAddress}
                onChange={(e) => s.setDeliveryAddress(e.target.value)}
                placeholder="Yetkazib berish manzili (ixtiyoriy)"
                className="h-10 rounded-lg border border-border bg-background px-3 text-sm outline-none focus:border-accent"
              />
              <div className="grid grid-cols-2 gap-2">
                <div className="flex flex-col gap-1 text-xs text-muted">
                  Yetkazib berish sanasi *
                  <DeliveryDatePicker value={s.deliveryDate} onChange={s.setDeliveryDate} min={s.today()} />
                </div>
                <div className="flex flex-col gap-1 text-xs text-muted">
                  Yetkazib berish vaqti *
                  <DeliveryTimePicker value={s.deliveryTime} onChange={s.setDeliveryTime} />
                </div>
              </div>
            </>
          )}
        </div>

        <div className="mt-3 grid grid-cols-3 gap-1.5">
          {s.paymentOptions.map((entry) => {
            const isCustom = entry.kind === "custom";
            const label = isCustom ? entry.name : entry.label;
            const isDeferred = isCustom && entry.name in s.deferredPaymentMethods;
            return (
              <button
                key={isCustom ? `custom:${entry.name}` : entry.method}
                onClick={() => s.choosePayment(entry)}
                title={isDeferred ? `${label} — to'lov keyinroq tushadi (uchinchi tomon)` : label}
                className={cn(
                  "flex items-center justify-center gap-1 truncate rounded-lg border border-border py-2 text-xs font-medium text-muted",
                  s.isPaymentActive(entry) && "border-accent bg-accent-soft text-accent"
                )}
              >
                {isDeferred && <Clock size={11} />}
                {label}
              </button>
            );
          })}
        </div>
        {s.hasDeferredSelection && (
          <div className="mt-2 flex flex-col gap-2 rounded-lg bg-surface-muted p-3">
            <p className="flex items-center gap-1.5 text-xs text-muted">
              <Clock size={12} />
              Pul uchinchi tomondan keyinroq tushadi (Moliya → Ishonch/Yuksalish)
            </p>
            <div className="flex flex-col gap-1 text-xs text-muted">
              Pul kelish sanasi *
              <DeliveryDatePicker value={s.settlementDate} onChange={s.setSettlementDate} min={s.today()} />
            </div>
            <input
              value={s.settlementNote}
              onChange={(e) => s.setSettlementNote(e.target.value)}
              placeholder="Izoh (ixtiyoriy)"
              className="h-10 rounded-lg border border-border bg-background px-3 text-sm outline-none focus:border-accent"
            />
          </div>
        )}

        {s.needsDueDate && (
          <div className="mt-2 flex flex-col gap-1 rounded-lg bg-surface-muted p-3 text-xs text-muted">
            Nasiya to&apos;lov muddati *
            <DeliveryDatePicker value={s.dueDate} onChange={s.setDueDate} min={s.today()} />
          </div>
        )}

        {s.method === "MIXED" && !s.standaloneCustomMethod && (
          <div className="mt-3 flex items-center justify-between gap-2 rounded-lg bg-surface-muted p-3 text-xs">
            {s.mixedEntered === s.total ? (
              <span className="text-muted">
                Naqd: <strong className="text-foreground">{formatSom(s.mixedCash)}</strong> · Karta:{" "}
                <strong className="text-foreground">{formatSom(s.mixedCard)}</strong> · Nasiya:{" "}
                <strong className="text-foreground">{formatSom(s.mixedCredit)}</strong>
                {s.customPaymentMethods.map((m) =>
                  s.mixedCustomAmounts[m] ? (
                    <span key={m}>
                      {" "}
                      · {m}: <strong className="text-foreground">{formatSom(s.mixedCustomAmounts[m])}</strong>
                    </span>
                  ) : null
                )}
              </span>
            ) : (
              <span className="text-danger">Summalar taqsimlanmagan</span>
            )}
            <button
              type="button"
              onClick={() => s.setMixedModalOpen(true)}
              className="shrink-0 font-medium text-accent hover:underline"
            >
              O&apos;zgartirish
            </button>
          </div>
        )}

        {s.error && <p className="mt-3 text-sm text-danger">{s.error}</p>}
        {s.success && (
          <div className="mt-3 flex items-center justify-between gap-2">
            <p className="flex items-center gap-1.5 text-sm text-accent">
              <CheckCircle2 size={14} /> Sotuv muvaffaqiyatli saqlandi
            </p>
            {s.receipt && s.lastSale && !s.receipt.autoPrint && (
              <button
                onClick={() => s.setReceiptPreviewOpen(true)}
                className="flex items-center gap-1 text-xs font-medium text-accent hover:underline"
              >
                <Printer size={12} /> Chek chiqarish
              </button>
            )}
          </div>
        )}

        <div className="mt-4 flex gap-2">
          <Button
            size="lg"
            variant="secondary"
            disabled={s.submitting || s.cart.length === 0}
            onClick={() => s.setPostponeOpen(true)}
            title="Savdoni keyinroq yakunlash uchun saqlash"
          >
            <PauseCircle size={16} />
            Kechiktirish
          </Button>
          <Button size="lg" className="flex-1" disabled={s.submitting || !!s.blocker} onClick={() => void s.checkout()}>
            {s.submitting && <Loader2 size={16} className="animate-spin" />}
            To&apos;lov qilish
          </Button>
        </div>
      </Card>
    </div>
  );
}
