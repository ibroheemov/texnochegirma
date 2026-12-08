"use client";

import { useState } from "react";
import { ArrowDownWideNarrow, Check, History, MapPin, Pencil, Phone, Plus, Search, Trash2, UserRound, X } from "lucide-react";
import { ActionSheet } from "@/components/ui/ActionSheet";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { Button } from "@/components/ui/Button";
import { formatSom } from "@/lib/format";
import { cn } from "@/lib/cn";
import type { CustomerRow } from "@/lib/types";

export type CustomerStatus = "all" | "debtors" | "paid" | "dueSoon";
export type CustomerSortKey = "orders" | "spent" | "debt";

const SORTS: [CustomerSortKey | null, string][] = [
  [null, "Ism bo'yicha (A–Z)"],
  ["orders", "Buyurtmalar soni"],
  ["spent", "Jami xaridlar"],
  ["debt", "Nasiya qarzi"],
];

/** Phone customer list: search, status chips, sort sheet, rows that open a details-and-actions sheet. */
export function CustomerListMobile({
  customers,
  statusOptions,
  status,
  onStatus,
  query,
  onQuery,
  sortKey,
  sortDir,
  onSort,
  error,
  onAdd,
  onEdit,
  onDelete,
  onPurchases,
}: {
  customers: CustomerRow[];
  statusOptions: [CustomerStatus, string][];
  status: CustomerStatus;
  onStatus: (value: CustomerStatus) => void;
  query: string;
  onQuery: (value: string) => void;
  sortKey: CustomerSortKey | null;
  sortDir: "asc" | "desc";
  onSort: (key: CustomerSortKey | null, dir: "asc" | "desc") => void;
  error: string;
  onAdd: () => void;
  onEdit: (c: CustomerRow) => void;
  onDelete: (c: CustomerRow) => void;
  onPurchases: (c: CustomerRow) => void;
}) {
  const [selected, setSelected] = useState<CustomerRow | null>(null);
  const [sortOpen, setSortOpen] = useState(false);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex gap-2">
        <div className="relative min-w-0 flex-1">
          <Search size={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" />
          <input
            type="search"
            value={query}
            onChange={(e) => onQuery(e.target.value)}
            placeholder="Ism yoki telefon"
            enterKeyHint="search"
            aria-label="Mijoz qidirish"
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
          onClick={() => setSortOpen(true)}
          aria-label="Saralash"
          className={cn(
            "tap flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border bg-surface",
            sortKey ? "border-accent text-accent" : "border-border"
          )}
        >
          <ArrowDownWideNarrow size={20} />
        </button>
      </div>

      <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4">
        {statusOptions.map(([key, label]) => (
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
      </div>

      {error && (
        <p className="rounded-xl bg-danger-soft px-3.5 py-3 text-sm text-danger" role="alert">
          {error}
        </p>
      )}

      {customers.length === 0 ? (
        <div className="flex flex-col items-center gap-3 py-14 text-center text-muted">
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-surface-muted">
            <UserRound size={26} />
          </span>
          <p className="text-[15px] font-medium text-foreground">Mijoz topilmadi</p>
        </div>
      ) : (
        <ul className="flex flex-col divide-y divide-border overflow-hidden rounded-2xl border border-border bg-surface">
          {customers.map((c) => (
            <li key={c.id}>
              <button
                type="button"
                onClick={() => setSelected(c)}
                className="tap flex w-full items-center gap-3 px-3 py-3 text-left active:bg-surface-muted"
              >
                <span
                  className={cn(
                    "flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-sm font-bold",
                    c.debt > 0 ? "bg-danger-soft text-danger" : "bg-accent-soft text-accent"
                  )}
                >
                  {c.name.slice(0, 1).toUpperCase()}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-medium">{c.name}</span>
                  <span className="block truncate text-xs text-muted">
                    {c.phone || "Telefon yo'q"} · {c.ordersCount} ta xarid
                  </span>
                </span>
                <span className="shrink-0 text-right">
                  {c.debt > 0 ? (
                    <>
                      <span className="block text-sm font-bold tabular-nums text-danger">{formatSom(c.debt)}</span>
                      <span
                        className={cn(
                          "block text-[11px] font-medium",
                          c.overdue ? "text-danger" : c.dueSoon ? "text-warning" : "text-muted"
                        )}
                      >
                        {c.overdue ? "muddati o'tgan" : c.dueSoon ? "muddati yaqin" : "qarz"}
                      </span>
                    </>
                  ) : (
                    <>
                      <span className="block text-sm font-semibold tabular-nums">{formatSom(c.totalSpent)}</span>
                      <span className="block text-[11px] text-muted">xaridlar</span>
                    </>
                  )}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="h-20" />
      <button
        type="button"
        onClick={onAdd}
        className="tap fixed bottom-[calc(var(--bottom-nav-h)+var(--safe-bottom)+0.75rem)] right-4 z-30 flex h-14 items-center gap-2 rounded-2xl bg-accent pl-4 pr-5 text-[15px] font-semibold text-accent-foreground shadow-lg"
      >
        <Plus size={22} /> Mijoz
      </button>

      <ActionSheet
        open={!!selected}
        onClose={() => setSelected(null)}
        title={selected?.name ?? ""}
        header={
          selected && (
            <div className="flex flex-col gap-3 rounded-2xl bg-surface-muted p-4 text-sm">
              {selected.phone && (
                <p className="flex items-center gap-2">
                  <Phone size={15} className="text-muted" /> {selected.phone}
                </p>
              )}
              {selected.address && (
                <p className="flex items-start gap-2">
                  <MapPin size={15} className="mt-0.5 shrink-0 text-muted" /> {selected.address}
                </p>
              )}
              <dl className="flex flex-col gap-1.5 border-t border-border pt-3">
                <div className="flex justify-between gap-3">
                  <dt className="shrink-0 whitespace-nowrap text-muted">Xaridlar soni</dt>
                  <dd className="font-semibold">{selected.ordersCount}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="shrink-0 whitespace-nowrap text-muted">Jami xaridlar</dt>
                  <dd className="font-semibold tabular-nums">{formatSom(selected.totalSpent)}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="shrink-0 whitespace-nowrap text-muted">Nasiya qarzi</dt>
                  <dd className={cn("text-right font-semibold tabular-nums", selected.debt > 0 ? "text-danger" : "text-accent")}>
                    {selected.debt > 0 ? formatSom(selected.debt) : "Qarzi yo'q"}
                    {(selected.overdue || selected.dueSoon) && selected.debt > 0 && (
                      <span className="block text-xs font-medium">
                        {selected.overdue ? "muddati o'tgan" : "muddati yaqin"}
                      </span>
                    )}
                  </dd>
                </div>
              </dl>
            </div>
          )
        }
        actions={
          selected
            ? [
                {
                  label: "Qo'ng'iroq qilish",
                  icon: Phone,
                  hidden: !selected.phone,
                  onClick: () => {
                    window.location.href = `tel:${selected.phone!.replace(/[^\d+]/g, "")}`;
                  },
                },
                { label: "Xaridlar tarixi", icon: History, onClick: () => onPurchases(selected) },
                { label: "Tahrirlash", icon: Pencil, onClick: () => onEdit(selected) },
                { label: "O'chirish", icon: Trash2, danger: true, onClick: () => onDelete(selected) },
              ]
            : []
        }
      />

      <BottomSheet open={sortOpen} onClose={() => setSortOpen(false)} title="Saralash" bodyClassName="flex flex-col gap-4">
        <div className="flex flex-col divide-y divide-border overflow-hidden rounded-2xl border border-border">
          {SORTS.map(([key, label]) => (
            <button
              key={label}
              type="button"
              onClick={() => onSort(key, sortDir)}
              className={cn(
                "tap flex min-h-[52px] items-center justify-between px-4 text-left text-[15px]",
                sortKey === key && "font-semibold text-accent"
              )}
            >
              {label}
              {sortKey === key && <Check size={20} />}
            </button>
          ))}
        </div>
        {sortKey && (
          <div className="flex rounded-xl bg-surface-muted p-1" role="radiogroup" aria-label="Tartib">
            {(
              [
                ["desc", "Ko'pdan kamga"],
                ["asc", "Kamdan ko'pga"],
              ] as const
            ).map(([dir, label]) => (
              <button
                key={dir}
                type="button"
                role="radio"
                aria-checked={sortDir === dir}
                onClick={() => onSort(sortKey, dir)}
                className={cn(
                  "tap h-10 flex-1 rounded-lg text-sm font-medium text-muted",
                  sortDir === dir && "bg-surface text-foreground shadow-sm"
                )}
              >
                {label}
              </button>
            ))}
          </div>
        )}
        <Button size="lg" onClick={() => setSortOpen(false)}>
          Tayyor
        </Button>
      </BottomSheet>
    </div>
  );
}
