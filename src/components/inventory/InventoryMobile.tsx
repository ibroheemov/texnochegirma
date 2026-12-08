"use client";

import { useEffect, useRef, useState } from "react";
import type { Category, Product } from "@prisma/client";
import {
  Barcode,
  Expand,
  FileSpreadsheet,
  Flame,
  Loader2,
  MoreHorizontal,
  MoreVertical,
  PackageSearch,
  Pencil,
  Plus,
  Search,
  SlidersHorizontal,
  Trash2,
  Truck,
  Upload,
  X,
} from "lucide-react";
import { ActionSheet } from "@/components/ui/ActionSheet";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ProductImage } from "@/components/ui/ProductImage";
import { PeriodSelect } from "@/components/pos/PeriodSelect";
import type { PeriodValue } from "@/lib/period";
import { formatSom } from "@/lib/format";
import { productImages } from "@/lib/productImages";
import { cn } from "@/lib/cn";

type ProductWithCategory = Product & { category: Category | null };
export type InventoryStatus = "all" | "available" | "low" | "out" | "discount";

const STATUSES: [InventoryStatus, string][] = [
  ["all", "Barchasi"],
  ["available", "Mavjud"],
  ["discount", "Chegirmada"],
  ["low", "Kam qolgan"],
  ["out", "Tugagan"],
];

const PAGE = 40;

/**
 * Phone Ombor: sticky search with filter and "more" buttons, status chips, a product list (rendered in pages as
 * you scroll), a per-product action sheet and a floating "add product" button.
 */
export function InventoryMobile({
  products,
  total,
  query,
  onQuery,
  status,
  onStatus,
  filtersActive,
  onFilter,
  sortBySold,
  onSortBySold,
  soldPeriod,
  onSoldPeriod,
  soldLoading,
  soldMap,
  deleteError,
  deletingId,
  onAdd,
  onEdit,
  onRestock,
  onDelete,
  onZoom,
  onExport,
  onImport,
  onBarcode,
}: {
  products: ProductWithCategory[];
  total: number;
  query: string;
  onQuery: (value: string) => void;
  status: InventoryStatus;
  onStatus: (value: InventoryStatus) => void;
  filtersActive: boolean;
  onFilter: () => void;
  sortBySold: boolean;
  onSortBySold: () => void;
  soldPeriod: PeriodValue;
  onSoldPeriod: (value: PeriodValue) => void;
  soldLoading: boolean;
  soldMap: Record<string, number>;
  deleteError: string;
  deletingId: string | null;
  onAdd: () => void;
  onEdit: (p: ProductWithCategory) => void;
  onRestock: (p: ProductWithCategory) => void;
  onDelete: (p: ProductWithCategory) => void;
  onZoom: (p: ProductWithCategory) => void;
  onExport: () => void;
  onImport: () => void;
  onBarcode: () => void;
}) {
  const [menuFor, setMenuFor] = useState<ProductWithCategory | null>(null);
  const [moreOpen, setMoreOpen] = useState(false);
  const [visible, setVisible] = useState(PAGE);
  const sentinelRef = useRef<HTMLDivElement>(null);

  // A new search or filter starts again from the top page.
  const listKey = `${query}|${status}|${filtersActive}|${sortBySold}|${total}`;
  const [shownKey, setShownKey] = useState(listKey);
  if (shownKey !== listKey) {
    setShownKey(listKey);
    setVisible(PAGE);
  }

  useEffect(() => {
    const node = sentinelRef.current;
    if (!node) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) setVisible((v) => v + PAGE);
      },
      { rootMargin: "600px" }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [products.length, visible]);

  const shown = products.slice(0, visible);

  return (
    <div className="flex flex-col">
      <div className="sticky top-[calc(3.5rem+var(--safe-top))] z-20 -mx-4 bg-background/95 px-4 pb-3 pt-2 backdrop-blur">
        <div className="flex gap-2">
          <div className="relative min-w-0 flex-1">
            <Search size={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" />
            <input
              type="search"
              value={query}
              onChange={(e) => onQuery(e.target.value)}
              placeholder="Nomi yoki SKU"
              enterKeyHint="search"
              aria-label="Mahsulot qidirish"
              className="h-12 w-full rounded-xl border border-border bg-surface pl-11 pr-10 text-base outline-none placeholder:text-muted focus:border-accent [&::-webkit-search-cancel-button]:hidden"
            />
            {query && (
              <button
                type="button"
                onClick={() => onQuery("")}
                aria-label="Qidiruvni tozalash"
                className="tap absolute right-1 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center text-muted"
              >
                <X size={18} />
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={onFilter}
            aria-label={filtersActive ? "Filtr (faol)" : "Filtr"}
            className={cn(
              "tap relative flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border bg-surface",
              filtersActive ? "border-accent text-accent" : "border-border text-foreground"
            )}
          >
            <SlidersHorizontal size={20} />
            {filtersActive && <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-accent" />}
          </button>
          <button
            type="button"
            onClick={() => setMoreOpen(true)}
            aria-label="Boshqa amallar"
            className="tap flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-border bg-surface"
          >
            <MoreHorizontal size={20} />
          </button>
        </div>

        <div className="no-scrollbar -mx-4 mt-3 flex gap-2 overflow-x-auto px-4">
          {STATUSES.map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => onStatus(key)}
              aria-pressed={status === key}
              className={cn(
                "tap h-9 shrink-0 rounded-full px-3.5 text-sm font-medium",
                status === key ? "bg-foreground text-background" : "border border-border bg-surface text-muted"
              )}
            >
              {label}
            </button>
          ))}
          <button
            type="button"
            onClick={onSortBySold}
            aria-pressed={sortBySold}
            className={cn(
              "tap flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-sm font-medium",
              sortBySold ? "bg-accent text-accent-foreground" : "border border-border bg-surface text-muted"
            )}
          >
            <Flame size={15} /> Eng ko&apos;p sotilgan
            {sortBySold && soldLoading && <Loader2 size={14} className="animate-spin" />}
          </button>
        </div>
        {sortBySold && (
          <div className="mt-3 flex items-center justify-between gap-2">
            <span className="text-sm text-muted">Sotuvlar davri</span>
            <PeriodSelect value={soldPeriod} onChange={onSoldPeriod} />
          </div>
        )}
      </div>

      {deleteError && (
        <p className="mb-3 rounded-xl bg-danger-soft px-3.5 py-3 text-sm text-danger" role="alert">
          {deleteError}
        </p>
      )}

      <p className="mb-2 px-1 text-sm text-muted">{total} ta mahsulot</p>

      {products.length === 0 ? (
        <div className="flex flex-col items-center gap-3 py-16 text-center text-muted">
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-surface-muted">
            <PackageSearch size={26} />
          </span>
          <p className="text-[15px] font-medium text-foreground">Hech narsa topilmadi</p>
          <Button variant="secondary" size="lg" onClick={onAdd}>
            <Plus size={18} /> Mahsulot qo&apos;shish
          </Button>
        </div>
      ) : (
        <ul className="flex flex-col divide-y divide-border overflow-hidden rounded-2xl border border-border bg-surface">
          {shown.map((p) => {
            const out = p.stock <= 0;
            const low = !out && p.stock <= p.lowStockAt;
            const sold = soldMap[p.id] ?? 0;
            return (
              <li key={p.id} className="flex items-stretch">
                <button
                  type="button"
                  onClick={() => onEdit(p)}
                  className="tap flex min-w-0 flex-1 items-center gap-3 py-3 pl-3 text-left active:bg-surface-muted"
                >
                  <ProductImage src={p.imageUrl} name={p.name} className="h-14 w-14 shrink-0 rounded-xl text-sm" />
                  <span className="min-w-0 flex-1">
                    <span className="line-clamp-2 text-[15px] font-medium leading-snug">{p.name}</span>
                    <span className="mt-0.5 block truncate text-xs text-muted">
                      {p.sku}
                      {p.category && ` · ${p.category.name}`}
                    </span>
                    <span className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span
                        className={cn(
                          "whitespace-nowrap text-[15px] font-bold tabular-nums",
                          p.onSale && p.salePrice && "text-danger"
                        )}
                      >
                        {formatSom(p.onSale && p.salePrice ? p.salePrice : p.price)}
                      </span>
                      <span
                        className={cn(
                          "whitespace-nowrap text-xs font-medium",
                          out ? "text-danger" : low ? "text-warning" : "text-accent"
                        )}
                      >
                        {out ? "Tugagan" : low ? `Kam qoldi · ${p.stock}` : `${p.stock} ${p.unit ?? "dona"}`}
                      </span>
                      {sortBySold && sold > 0 && (
                        <Badge tone="info" className="px-2 py-0.5">
                          <Flame size={10} /> {sold} sotildi
                        </Badge>
                      )}
                    </span>
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setMenuFor(p)}
                  disabled={deletingId === p.id}
                  aria-label={`${p.name}: amallar`}
                  className="tap flex w-12 shrink-0 items-center justify-center text-muted"
                >
                  {deletingId === p.id ? <Loader2 size={18} className="animate-spin" /> : <MoreVertical size={20} />}
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {visible < products.length && (
        <div ref={sentinelRef} className="flex justify-center py-6 text-muted">
          <Loader2 size={20} className="animate-spin" />
        </div>
      )}

      {/* Room for the floating button so it never covers the last row. */}
      <div className="h-20" />

      <button
        type="button"
        onClick={onAdd}
        className="tap fixed bottom-[calc(var(--bottom-nav-h)+var(--safe-bottom)+0.75rem)] right-4 z-30 flex h-14 items-center gap-2 rounded-2xl bg-accent pl-4 pr-5 text-[15px] font-semibold text-accent-foreground shadow-lg"
      >
        <Plus size={22} /> Mahsulot
      </button>

      <ActionSheet
        open={!!menuFor}
        onClose={() => setMenuFor(null)}
        title={menuFor?.name ?? ""}
        description={menuFor ? `${menuFor.sku} · ${menuFor.stock} dona omborda` : undefined}
        actions={
          menuFor
            ? [
                { label: "Tahrirlash", icon: Pencil, onClick: () => onEdit(menuFor) },
                { label: "Tovar kirimi", icon: Truck, onClick: () => onRestock(menuFor) },
                {
                  label: "Rasmlarni ko'rish",
                  icon: Expand,
                  onClick: () => onZoom(menuFor),
                  hidden: productImages(menuFor).length === 0,
                },
                { label: "O'chirish", icon: Trash2, danger: true, onClick: () => onDelete(menuFor) },
              ]
            : []
        }
      />

      <ActionSheet
        open={moreOpen}
        onClose={() => setMoreOpen(false)}
        title="Ombor amallari"
        actions={[
          { label: "Excelga yuklash", icon: FileSpreadsheet, onClick: onExport },
          { label: "Exceldan import qilish", icon: Upload, onClick: onImport },
          { label: "Shtrix kod etiketkalari", icon: Barcode, onClick: onBarcode },
        ]}
      />
    </div>
  );
}
