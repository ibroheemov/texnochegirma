"use client";

import { useState } from "react";
import type { Category } from "@prisma/client";
import {
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Expand,
  Loader2,
  Minus,
  Plus,
  Printer,
  ScanBarcode,
  Search,
  ShoppingCart,
  X,
} from "lucide-react";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { Button } from "@/components/ui/Button";
import { ProductImage } from "@/components/ui/ProductImage";
import { formatSom } from "@/lib/format";
import { productImages } from "@/lib/productImages";
import { METHOD_LABEL } from "@/lib/receipt";
import { cn } from "@/lib/cn";
import { MobileCheckout } from "./MobileCheckout";
import { STATUS_FILTERS, type PosSale, type ProductWithCategory } from "./usePosSale";

function haptic() {
  try {
    navigator.vibrate?.(8);
  } catch {
    /* not supported */
  }
}

/**
 * Phone Kassa: a sticky search bar with filter chips, a two-column product grid where a tap adds to the cart,
 * and a floating cart bar that opens the full-screen checkout.
 */
export function PosMobile({
  s,
  categories,
  hasBottomNav,
}: {
  s: PosSale;
  categories: Category[];
  /** Employees have no bottom bar, so the cart bar sits lower for them. */
  hasBottomNav: boolean;
}) {
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [categoryOpen, setCategoryOpen] = useState(false);
  const [doneOpen, setDoneOpen] = useState(false);
  // Nothing left to pay for (postponed, cleared or the last line removed): back to the products.
  if (checkoutOpen && s.cart.length === 0 && !s.submitting) setCheckoutOpen(false);
  const category = categories.find((c) => c.id === s.categoryId);
  const showSkeleton = s.loading && s.products.length === 0;

  return (
    <div className="flex flex-col">
      {/* Search and filters stay under the app bar while the grid scrolls. */}
      <div className="sticky top-[calc(3.5rem+var(--safe-top))] z-20 -mx-4 bg-background/95 px-4 pb-3 pt-2 backdrop-blur">
        <div className="flex gap-2">
          <div className="relative min-w-0 flex-1">
            <Search size={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" />
            <input
              type="search"
              value={s.query}
              onChange={(e) => s.setQuery(e.target.value)}
              placeholder="Mahsulot qidirish"
              enterKeyHint="search"
              aria-label="Mahsulot qidirish"
              className="h-12 w-full rounded-xl border border-border bg-surface pl-11 pr-10 text-base outline-none placeholder:text-muted focus:border-accent [&::-webkit-search-cancel-button]:hidden"
            />
            {s.loading ? (
              <Loader2 size={18} className="absolute right-3 top-1/2 -translate-y-1/2 animate-spin text-accent" />
            ) : (
              s.query && (
                <button
                  type="button"
                  onClick={() => s.setQuery("")}
                  aria-label="Qidiruvni tozalash"
                  className="tap absolute right-1 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center text-muted"
                >
                  <X size={18} />
                </button>
              )
            )}
          </div>
          <button
            type="button"
            onClick={() => s.setScannerOpen(true)}
            aria-label="Shtrix kodni skanerlash"
            className="tap flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-accent text-accent-foreground"
          >
            <ScanBarcode size={20} />
          </button>
          <button
            type="button"
            onClick={() => s.setDraftsOpen(true)}
            aria-label={`Kechiktirilgan savdolar: ${s.waitingDrafts.length}`}
            className="tap relative flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-border bg-surface text-foreground"
          >
            <Clock size={20} />
            {s.waitingDrafts.length > 0 && (
              <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-warning px-1 text-[11px] font-bold text-white">
                {s.waitingDrafts.length}
              </span>
            )}
          </button>
        </div>

        <div className="no-scrollbar -mx-4 mt-3 flex gap-2 overflow-x-auto px-4">
          <button
            type="button"
            onClick={() => setCategoryOpen(true)}
            className={cn(
              "tap flex h-9 shrink-0 items-center gap-1 rounded-full border px-3.5 text-sm font-medium",
              category ? "border-accent bg-accent-soft text-accent" : "border-border bg-surface text-foreground"
            )}
          >
            <span className="max-w-[140px] truncate">{category?.name ?? "Kategoriya"}</span>
            <ChevronDown size={16} />
          </button>
          {STATUS_FILTERS.map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => s.setStatus(key)}
              aria-pressed={s.status === key}
              className={cn(
                "tap h-9 shrink-0 rounded-full px-3.5 text-sm font-medium",
                s.status === key ? "bg-foreground text-background" : "border border-border bg-surface text-muted"
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {s.error && !checkoutOpen && (
        <div className="mb-3 flex items-start gap-2 rounded-xl bg-danger-soft px-3.5 py-3 text-sm text-danger" role="alert">
          <span className="flex-1">{s.error}</span>
          <button type="button" onClick={() => s.setError("")} aria-label="Yopish" className="tap -m-1 p-1">
            <X size={16} />
          </button>
        </div>
      )}

      {showSkeleton ? (
        <div className="grid grid-cols-2 gap-3 min-[560px]:grid-cols-3">
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="overflow-hidden rounded-2xl border border-border bg-surface">
              <div className="aspect-square animate-pulse bg-surface-muted" />
              <div className="flex flex-col gap-2 p-3">
                <div className="h-3.5 w-4/5 animate-pulse rounded bg-surface-muted" />
                <div className="h-3.5 w-1/2 animate-pulse rounded bg-surface-muted" />
              </div>
            </div>
          ))}
        </div>
      ) : s.products.length === 0 ? (
        <div className="flex flex-col items-center gap-3 py-16 text-center text-muted">
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-surface-muted">
            <Search size={24} />
          </span>
          <p className="text-[15px] font-medium text-foreground">Hech narsa topilmadi</p>
          {(s.query || s.categoryId || s.status !== "all") && (
            <Button
              variant="secondary"
              onClick={() => {
                s.setQuery("");
                s.setCategoryId(undefined);
                s.setStatus("all");
              }}
            >
              Filtrlarni tozalash
            </Button>
          )}
        </div>
      ) : (
        <div className={cn("grid grid-cols-2 gap-3 transition-opacity min-[560px]:grid-cols-3", s.loading && "opacity-60")}>
          {s.sortedProducts.map((p) => (
            <ProductCard key={p.id} s={s} p={p} qty={s.qtyInCart.get(p.id) ?? 0} />
          ))}
        </div>
      )}

      {/* Room for the floating cart bar so the last row is not hidden under it. */}
      {s.cart.length > 0 && <div className="h-20" />}

      {s.cart.length > 0 && !checkoutOpen && (
        <button
          type="button"
          onClick={() => setCheckoutOpen(true)}
          className={cn(
            "tap anim-fade-in fixed inset-x-3 z-30 flex h-14 items-center gap-3 rounded-2xl bg-accent px-4 text-accent-foreground shadow-lg",
            hasBottomNav
              ? "bottom-[calc(var(--bottom-nav-h)+var(--safe-bottom)+0.5rem)]"
              : "bottom-[calc(var(--safe-bottom)+0.75rem)]"
          )}
        >
          <span className="relative">
            <ShoppingCart size={22} />
            <span
              key={s.totalQty}
              className="anim-pop absolute -right-2.5 -top-2 flex h-5 min-w-5 items-center justify-center rounded-full bg-white px-1 text-[11px] font-bold text-accent"
            >
              {s.totalQty}
            </span>
          </span>
          <span className="flex-1 pl-1 text-left text-[15px] font-semibold">Savatcha</span>
          <span className="text-base font-bold tabular-nums">{formatSom(s.total)}</span>
          <ChevronUp size={20} />
        </button>
      )}

      <MobileCheckout
        s={s}
        open={checkoutOpen}
        onClose={() => setCheckoutOpen(false)}
        onSold={() => {
          setCheckoutOpen(false);
          setDoneOpen(true);
        }}
      />

      <BottomSheet open={categoryOpen} onClose={() => setCategoryOpen(false)} title="Kategoriya" bodyClassName="px-0 pb-4">
        <ul className="flex flex-col">
          {[{ id: "", name: "Barcha kategoriyalar" }, ...categories].map((c) => {
            const active = (s.categoryId ?? "") === c.id;
            return (
              <li key={c.id || "all"}>
                <button
                  type="button"
                  onClick={() => {
                    s.setCategoryId(c.id || undefined);
                    setCategoryOpen(false);
                  }}
                  className={cn(
                    "tap flex min-h-[52px] w-full items-center gap-3 px-5 text-left text-[15px] active:bg-surface-muted",
                    active && "font-semibold text-accent"
                  )}
                >
                  <span className="flex-1 truncate">{c.name}</span>
                  {active && <Check size={20} />}
                </button>
              </li>
            );
          })}
        </ul>
      </BottomSheet>

      <BottomSheet open={doneOpen && !!s.lastSale} onClose={() => setDoneOpen(false)} title="Sotuv yakunlandi">
        {s.lastSale && (
          <div className="flex flex-col items-center gap-2 pb-2 pt-2 text-center">
            <span className="anim-pop flex h-16 w-16 items-center justify-center rounded-full bg-accent-soft text-accent">
              <CheckCircle2 size={36} />
            </span>
            <p className="mt-1 text-2xl font-bold tabular-nums">{formatSom(s.lastSale.total)}</p>
            <p className="text-sm text-muted">
              {[
                s.lastSale.number && `Chek #${s.lastSale.number}`,
                METHOD_LABEL[s.lastSale.method] ?? s.lastSale.method,
                s.lastSale.customerName,
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
            {s.receipt?.autoPrint && <p className="text-xs text-muted">Chek avtomatik chop etildi</p>}
            <div className="mt-4 flex w-full gap-2">
              {s.receipt && !s.receipt.autoPrint && (
                <Button
                  variant="secondary"
                  size="lg"
                  className="flex-1"
                  onClick={() => {
                    setDoneOpen(false);
                    s.setReceiptPreviewOpen(true);
                  }}
                >
                  <Printer size={18} />
                  Chek
                </Button>
              )}
              <Button size="lg" className="flex-1" onClick={() => setDoneOpen(false)}>
                Yangi sotuv
              </Button>
            </div>
          </div>
        )}
      </BottomSheet>
    </div>
  );
}

function ProductCard({ s, p, qty }: { s: PosSale; p: ProductWithCategory; qty: number }) {
  const out = p.stock <= 0;
  const low = !out && p.stock <= p.lowStockAt;
  const hasImages = productImages(p).length > 0;
  const price = p.onSale && p.salePrice ? p.salePrice : p.price;

  return (
    <div
      className={cn(
        "relative flex flex-col overflow-hidden rounded-2xl border bg-surface transition-shadow",
        qty > 0 ? "border-accent ring-1 ring-accent" : "border-border",
        out && "opacity-55"
      )}
    >
      <button
        type="button"
        onClick={() => {
          s.addToCart(p);
          haptic();
        }}
        disabled={out || qty >= p.stock}
        aria-label={`${p.name}, ${formatSom(price)}. Savatchaga qo'shish`}
        className="tap flex flex-1 flex-col text-left disabled:cursor-not-allowed"
      >
        <span className="relative block w-full">
          <ProductImage src={p.imageUrl} name={p.name} className="aspect-square w-full text-2xl" />
          {p.onSale && p.salePrice && (
            <span className="absolute left-2 top-2 rounded-full bg-danger px-2 py-0.5 text-[11px] font-semibold text-white">
              Chegirma
            </span>
          )}
          {qty === 0 && !out && (
            <span className="absolute bottom-2 right-2 flex h-9 w-9 items-center justify-center rounded-full bg-accent text-accent-foreground shadow-md">
              <Plus size={20} />
            </span>
          )}
        </span>
        <span className="flex flex-1 flex-col gap-1 p-3">
          <span className="line-clamp-2 text-sm font-semibold leading-snug">{p.name}</span>
          <span className={cn("text-xs", out ? "text-danger" : low ? "text-warning" : "text-muted")}>
            {out ? "Tugagan" : low ? `Kam qoldi · ${p.stock} dona` : `${p.stock} dona`}
          </span>
          <span className="mt-auto block min-w-0 pt-1">
            <span
              className={cn(
                "block truncate text-[15px] font-bold tabular-nums",
                p.onSale && p.salePrice && "text-danger"
              )}
            >
              {formatSom(price)}
            </span>
            {p.onSale && p.salePrice && (
              <span className="block truncate text-xs tabular-nums text-muted line-through">{formatSom(p.price)}</span>
            )}
          </span>
        </span>
      </button>

      {hasImages && (
        <button
          type="button"
          onClick={() => {
            s.setLightboxProduct(p);
            s.setLightboxIndex(0);
          }}
          aria-label={`${p.name} rasmini kattalashtirish`}
          className="tap absolute right-1 top-1 flex h-10 w-10 items-center justify-center"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur-sm">
            <Expand size={15} />
          </span>
        </button>
      )}

      {qty > 0 && (
        <div className="flex items-center justify-between border-t border-border px-1.5 py-1.5">
          <button
            type="button"
            onClick={() => s.changeQty(p.id, -1)}
            aria-label={`${p.name}: kamaytirish`}
            className="tap flex h-10 w-10 items-center justify-center rounded-full bg-surface-muted"
          >
            <Minus size={18} />
          </button>
          <span className="text-base font-bold tabular-nums text-accent" aria-live="polite">
            {qty}
          </span>
          <button
            type="button"
            onClick={() => {
              s.addToCart(p);
              haptic();
            }}
            disabled={qty >= p.stock}
            aria-label={`${p.name}: ko'paytirish`}
            className="tap flex h-10 w-10 items-center justify-center rounded-full bg-accent text-accent-foreground disabled:opacity-40"
          >
            <Plus size={18} />
          </button>
        </div>
      )}
    </div>
  );
}
