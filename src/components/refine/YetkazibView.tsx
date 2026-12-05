"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FROM_TILL_LABEL, OUTSIDE_TILL_HINT, OUTSIDE_TILL_LABEL, TILL_SOURCE_LABEL } from "@/lib/tillSource";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  Loader2,
  Plus,
  Search,
  Truck,
  Upload,
  Wallet,
  X,
} from "lucide-react";
import { formatCompact, formatDate, formatNumber, formatSom } from "@/lib/format";
import { formatUzLocalInput, isValidUzPhone } from "@/lib/phone";
import "./sotuvlar.css";
import "./yetkazib.css";

type SupplierRow = {
  id: string;
  name: string;
  phone: string | null;
  markupPercent: number;
  distinctProducts: number;
  totalUnits: number;
  totalAmount: number;
  totalUsd: number;
  cash: number;
  card: number;
  debt: number;
  debtUsd: number;
  debtUsdEstimated: boolean;
  receiptsCount: number;
  stockValue: number;
};

type ReceiptGroup = {
  date: string;
  products: { productName: string; qty: number; totalCost: number; debt: number; debtUsd: number }[];
  totalCost: number;
  debt: number;
  debtUsd: number;
  receiptIds: string[];
};

type SupplierDocument = { name: string; type: string; size: number; dataUrl: string };

type SupplierCard = {
  name: string;
  phone: string | null;
  extraPhones: string[];
  markupPercent: number;
  note: string | null;
  legalName: string | null;
  legalAddress: string | null;
  country: string | null;
  bankAccount: string | null;
  inn: string | null;
  mfo: string | null;
  documents: SupplierDocument[] | null;
};

function fileSize(bytes: number) {
  return bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

type PayTarget = { supplierId: string | null; receiptIds?: string[] };

const PAGE_SIZES = [10, 20, 50];

function usd(amount: number) {
  return `$${amount.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
}

function paidOf(row: SupplierRow) {
  return Math.max(0, row.totalAmount - row.debt);
}

function hasDebt(row: SupplierRow) {
  return row.debt > 0 || row.debtUsd > 0;
}

function pageList(current: number, total: number) {
  const pages: number[] = [];
  for (let p = Math.max(1, current - 2); p <= Math.min(total, current + 2); p++) pages.push(p);
  return pages;
}

function csvCell(value: string | number) {
  const text = String(value);
  return /[",\n;]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function YetkazibView() {
  const [suppliers, setSuppliers] = useState<SupplierRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [onlyDebt, setOnlyDebt] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const [detailId, setDetailId] = useState<string | null>(null);
  const [form, setForm] = useState<{ supplier: SupplierRow | null } | null>(null);
  const [pay, setPay] = useState<PayTarget | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const firstRun = useRef(true);

  useEffect(() => {
    const controller = new AbortController();
    if (!firstRun.current) {
      setLoading(true);
    }
    firstRun.current = false;
    fetch("/api/suppliers", { signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) throw new Error("Yetkazib beruvchilarni yuklab bo‘lmadi");
        return (await res.json()) as { suppliers: SupplierRow[] };
      })
      .then((json) => {
        setSuppliers(json.suppliers);
        setError("");
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setError(err instanceof Error ? err.message : "Yetkazib beruvchilarni yuklab bo‘lmadi");
        setLoading(false);
      });
    return () => controller.abort();
  }, [refreshKey]);

  const reload = useCallback(() => setRefreshKey((key) => key + 1), []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const digits = q.replace(/\D/g, "");
    return suppliers.filter((s) => {
      if (onlyDebt && !hasDebt(s)) return false;
      if (!q) return true;
      return s.name.toLowerCase().includes(q) || (!!digits && (s.phone ?? "").replace(/\D/g, "").includes(digits));
    });
  }, [suppliers, query, onlyDebt]);

  const totals = useMemo(
    () => ({
      count: suppliers.length,
      indebted: suppliers.filter(hasDebt).length,
      purchases: suppliers.reduce((sum, s) => sum + s.totalAmount, 0),
      receipts: suppliers.reduce((sum, s) => sum + s.receiptsCount, 0),
      paid: suppliers.reduce((sum, s) => sum + paidOf(s), 0),
      debt: suppliers.reduce((sum, s) => sum + s.debt, 0),
      debtUsd: suppliers.reduce((sum, s) => sum + s.debtUsd, 0),
    }),
    [suppliers]
  );

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const current = Math.min(page, totalPages);
  const rows = filtered.slice((current - 1) * pageSize, current * pageSize);
  const rangeStart = filtered.length === 0 ? 0 : (current - 1) * pageSize + 1;
  const rangeEnd = Math.min(filtered.length, current * pageSize);
  const isFiltered = !!query.trim() || onlyDebt;
  const detail = suppliers.find((s) => s.id === detailId) ?? null;

  function exportCsv() {
    const header = ["Nomi", "Telefon", "Mahsulotlar soni", "Xaridlar summasi", "To‘langan", "Qarz"];
    const lines = filtered.map((s) =>
      [s.name, s.phone ?? "", s.distinctProducts, s.totalAmount, paidOf(s), s.debt].map(csvCell).join(",")
    );
    const blob = new Blob(["﻿" + [header.map(csvCell).join(","), ...lines].join("\n")], {
      type: "text/csv;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "yetkazib-beruvchilar.csv";
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="sv-page yb-page">
      <div className="page-h">
        <div className="ttl">
          <h1 className="t-h1">Yetkazib beruvchilar</h1>
          <p className="t-body-sm">Ta’minotchilar, xaridlar va qarzlar bilan hisob-kitob</p>
        </div>
        <div className="acts">
          <button type="button" className="btn btn-secondary btn-lg" onClick={() => setPay({ supplierId: null })}>
            <Wallet className="ic" size={18} />
            To‘lov qo‘shish
          </button>
          <button type="button" className="btn btn-primary btn-lg" onClick={() => setForm({ supplier: null })}>
            <Plus className="ic" size={18} />
            Yangi yetkazib beruvchi
          </button>
        </div>
      </div>

      <div className="sv-kpis">
        <div className="card kpi sv-kpi sv-hero sv-hero-primary">
          <div className="sv-kpi-body">
            <span className="kpi-label">Yetkazib beruvchilar</span>
            <span className="kpi-val">{formatNumber(totals.count)}<small>ta</small></span>
            <span className="kpi-foot">
              {totals.indebted > 0 ? `${totals.indebted} tasiga qarzimiz bor` : "Qarzlar yo‘q"}
            </span>
          </div>
        </div>
        <div className="card kpi sv-kpi sv-hero sv-hero-secondary">
          <div className="sv-kpi-body">
            <span className="kpi-label">Jami xaridlar</span>
            <span className="kpi-val">{formatCompact(totals.purchases)}<small>UZS</small></span>
            <span className="kpi-foot">{formatNumber(totals.receipts)} ta kirim</span>
          </div>
        </div>
        <div className="card kpi sv-kpi sv-hero sv-hero-info">
          <div className="sv-kpi-body">
            <span className="kpi-label">To‘langan</span>
            <span className="kpi-val">{formatCompact(totals.paid)}<small>UZS</small></span>
            <span className="kpi-foot">Naqd va karta bo‘yicha</span>
          </div>
        </div>
        <div className="card kpi sv-kpi sv-hero yb-hero-debt">
          <div className="sv-kpi-body">
            <span className="kpi-label">Umumiy qarz</span>
            <span className="kpi-val">{formatCompact(totals.debt)}<small>UZS</small></span>
            <span className="kpi-foot">
              {totals.debtUsd > 0 ? `≈ ${usd(totals.debtUsd)} joriy kurs bo‘yicha` : totals.debt > 0 ? "To‘lanishi kerak" : "Hammasi to‘langan"}
            </span>
          </div>
        </div>
      </div>

      <div className="card sv-card">
        <div className="tbl-bar sv-bar">
          <div className="control control-soft control-lg sv-search">
            <Search className="ic" size={16} />
            <input
              placeholder="Nomi yoki telefon"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setPage(1);
              }}
              aria-label="Yetkazib beruvchilarni qidirish"
            />
          </div>
          <span className="grow" />
          <div className="seg" role="tablist" aria-label="Holat">
            <button
              type="button"
              role="tab"
              aria-selected={!onlyDebt}
              className={!onlyDebt ? "is-active" : ""}
              onClick={() => {
                setOnlyDebt(false);
                setPage(1);
              }}
            >
              Barchasi
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={onlyDebt}
              className={onlyDebt ? "is-active" : ""}
              onClick={() => {
                setOnlyDebt(true);
                setPage(1);
              }}
            >
              Qarzdorlar
            </button>
          </div>
        </div>

        {error && <div className="alert alert-danger sv-error">{error}</div>}

        {loading && suppliers.length === 0 ? (
          <div className="empty">
            <Loader2 className="ic sv-spin" size={24} />
          </div>
        ) : filtered.length === 0 ? (
          <div className="empty">
            <span className="em-ic">
              <Truck className="ic" size={28} />
            </span>
            <h4>{isFiltered ? "Yetkazib beruvchi topilmadi" : "Yetkazib beruvchilar yo‘q"}</h4>
            <p>
              {isFiltered
                ? "Qidiruv yoki filtrni o‘zgartirib ko‘ring."
                : "Ta’minotchi qo‘shing, so‘ng Ombor sahifasida tovar kirimini shu ta’minotchi nomiga yozing."}
            </p>
            <div className="acts">
              {isFiltered ? (
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => {
                    setQuery("");
                    setOnlyDebt(false);
                  }}
                >
                  Filtrlarni tozalash
                </button>
              ) : (
                <button type="button" className="btn btn-primary" onClick={() => setForm({ supplier: null })}>
                  <Plus className="ic" size={16} />
                  Yangi yetkazib beruvchi
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className={`tbl-wrap${loading ? " sv-loading" : ""}`}>
            <table className="tbl sv-tbl">
              <thead>
                <tr>
                  <th>Nomi</th>
                  <th className="yb-col-phone">Telefon</th>
                  <th className="r yb-col-products">Mahsulotlar</th>
                  <th className="r">Xaridlar</th>
                  <th className="r yb-col-paid">To‘langan</th>
                  <th className="r">Qarz</th>
                  <th className="yb-col-act" aria-label="Amallar" />
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr
                    key={row.id}
                    className="sv-row"
                    tabIndex={0}
                    onClick={() => setDetailId(row.id)}
                    onKeyDown={(event) => {
                      if (event.target !== event.currentTarget) return;
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        setDetailId(row.id);
                      }
                    }}
                  >
                    <td>
                      <div className="yb-name">
                        <span className="yb-avatar" aria-hidden="true">
                          {row.name.trim().charAt(0).toUpperCase() || "?"}
                        </span>
                        <div className="sv-cell">
                          <b className="rf-ellipsis">{row.name}</b>
                          <span>{row.receiptsCount} ta kirim</span>
                        </div>
                      </div>
                    </td>
                    <td className="yb-col-phone mono">{row.phone ?? <span className="muted">—</span>}</td>
                    <td className="r yb-col-products mono">{formatNumber(row.distinctProducts)}</td>
                    <td className="r mono">{formatNumber(row.totalAmount)}</td>
                    <td className="r yb-col-paid mono">{formatNumber(paidOf(row))}</td>
                    <td className="r">
                      {hasDebt(row) ? (
                        <div className="sv-cell sv-amount">
                          <span className="badge badge-sm badge-danger mono">{formatNumber(row.debt)}</span>
                          {row.debtUsd > 0 && <span>{row.debtUsdEstimated ? "≈ " : ""}{usd(row.debtUsd)}</span>}
                        </div>
                      ) : (
                        <span className="muted">—</span>
                      )}
                    </td>
                    <td className="yb-col-act r">
                      {hasDebt(row) && (
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={(event) => {
                            event.stopPropagation();
                            setPay({ supplierId: row.id });
                          }}
                        >
                          To‘lash
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {filtered.length > 0 && (
          <div className="sv-foot">
            <div className="yb-foot-start">
              <span className="t-caption">
                {rangeStart}–{rangeEnd} / {filtered.length} ta yetkazib beruvchi
                {loading && <Loader2 className="ic sv-spin" size={14} />}
              </span>
              {totalPages > 1 && (
                <div className="pager" role="navigation" aria-label="Sahifalar">
                  <button type="button" disabled={current <= 1} onClick={() => setPage(current - 1)} aria-label="Oldingi sahifa">
                    <ChevronLeft className="ic" size={16} />
                  </button>
                  {pageList(current, totalPages).map((p) => (
                    <button
                      type="button"
                      key={p}
                      className={p === current ? "is-active" : ""}
                      aria-current={p === current ? "page" : undefined}
                      onClick={() => setPage(p)}
                    >
                      {p}
                    </button>
                  ))}
                  <button
                    type="button"
                    disabled={current >= totalPages}
                    onClick={() => setPage(current + 1)}
                    aria-label="Keyingi sahifa"
                  >
                    <ChevronRight className="ic" size={16} />
                  </button>
                </div>
              )}
            </div>
            <div className="yb-foot-end">
              <button type="button" className="btn btn-outline" onClick={exportCsv}>
                <Download className="ic" size={16} />
                Yuklab olish
              </button>
              <div className="control control-soft yb-size">
                <select
                  aria-label="Sahifadagi qatorlar soni"
                  value={pageSize}
                  onChange={(event) => {
                    setPageSize(Number(event.target.value));
                    setPage(1);
                  }}
                >
                  {PAGE_SIZES.map((size) => (
                    <option key={size} value={size}>
                      {size} qator
                    </option>
                  ))}
                </select>
                <ChevronDown className="ic" size={14} />
              </div>
            </div>
          </div>
        )}
      </div>

      {detail && (
        <SupplierDrawer
          supplier={detail}
          onClose={() => setDetailId(null)}
          onEdit={() => setForm({ supplier: detail })}
          onPay={(receiptIds) => setPay({ supplierId: detail.id, receiptIds })}
        />
      )}

      {form && (
        <SupplierFormDrawer
          supplier={form.supplier}
          onClose={() => setForm(null)}
          onSaved={() => {
            setForm(null);
            reload();
          }}
        />
      )}

      {pay && (
        <PayDrawer
          suppliers={suppliers}
          target={pay}
          onClose={() => setPay(null)}
          onPaid={() => {
            setPay(null);
            reload();
          }}
        />
      )}
    </div>
  );
}

/* ---------- Detail drawer ---------- */

function SupplierDrawer({
  supplier,
  onClose,
  onEdit,
  onPay,
}: {
  supplier: SupplierRow;
  onClose: () => void;
  onEdit: () => void;
  onPay: (receiptIds?: string[]) => void;
}) {
  const [tab, setTab] = useState<"overview" | "purchases" | "info">("overview");
  const [groups, setGroups] = useState<ReceiptGroup[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const supplierId = supplier.id;
  const receiptsKey = `${supplier.receiptsCount}:${supplier.debt}`;
  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/suppliers/${supplierId}/receipts?period=all`, { signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) throw new Error("Xaridlarni yuklab bo‘lmadi");
        return (await res.json()) as { groups: ReceiptGroup[] };
      })
      .then((json) => {
        setGroups(json.groups);
        setError("");
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setError(err instanceof Error ? err.message : "Xaridlarni yuklab bo‘lmadi");
      });
    return () => controller.abort();
  }, [supplierId, receiptsKey]);

  const paid = paidOf(supplier);
  const debtFree = !hasDebt(supplier);

  return (
    <div className="sv-overlay" onClick={onClose}>
      <aside
        className="drawer yb-drawer"
        role="dialog"
        aria-modal="true"
        aria-label="Yetkazib beruvchi tafsilotlari"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="drawer-h">
          <span className="yb-avatar yb-avatar-lg" aria-hidden="true">
            {supplier.name.trim().charAt(0).toUpperCase() || "?"}
          </span>
          <div className="sv-drawer-title">
            <b>{supplier.name}</b>
            <span className="t-caption mono">{supplier.phone ?? "Telefon kiritilmagan"}</span>
          </div>
          <button type="button" className="x-btn" onClick={onClose} aria-label="Yopish">
            <X className="ic" size={18} />
          </button>
        </div>

        <div className="drawer-b">
          <div className="seg yb-tabs" role="tablist" aria-label="Bo‘limlar">
            <button type="button" role="tab" aria-selected={tab === "overview"} className={tab === "overview" ? "is-active" : ""} onClick={() => setTab("overview")}>
              Umumiy
            </button>
            <button type="button" role="tab" aria-selected={tab === "purchases"} className={tab === "purchases" ? "is-active" : ""} onClick={() => setTab("purchases")}>
              Xaridlar
            </button>
            <button type="button" role="tab" aria-selected={tab === "info"} className={tab === "info" ? "is-active" : ""} onClick={() => setTab("info")}>
              Ma’lumot
            </button>
          </div>

          {tab === "overview" ? (
            <>
              <div className="panel sv-total">
                <span className="t-overline" style={{ color: debtFree ? "var(--success-text)" : "var(--danger-text)" }}>
                  Qarz
                </span>
                <b className="mono sv-total-val">{formatSom(supplier.debt)}</b>
                <div className="sv-total-foot">
                  <span>{debtFree ? "Hisob-kitob yopilgan" : supplier.debtUsd > 0 ? `${supplier.debtUsdEstimated ? "≈ " : "Dollarda: "}${usd(supplier.debtUsd)}` : "To‘lanmagan nasiya"}</span>
                </div>
              </div>

              <dl className="sv-facts">
                <div>
                  <dt>Xaridlar summasi</dt>
                  <dd className="mono">{formatSom(supplier.totalAmount)}</dd>
                </div>
                <div>
                  <dt>To‘langan</dt>
                  <dd className="mono">{formatSom(paid)}</dd>
                </div>
                <div>
                  <dt>Mahsulotlar</dt>
                  <dd>{formatNumber(supplier.distinctProducts)} xil · {formatNumber(supplier.totalUnits)} dona</dd>
                </div>
                <div>
                  <dt>Kirimlar soni</dt>
                  <dd>{formatNumber(supplier.receiptsCount)} ta</dd>
                </div>
                <div>
                  <dt>Naqd to‘langan</dt>
                  <dd className="mono">{formatSom(supplier.cash)}</dd>
                </div>
                <div>
                  <dt>Kartada to‘langan</dt>
                  <dd className="mono">{formatSom(supplier.card)}</dd>
                </div>
                <div className="yb-fact-wide">
                  <dt>Ombordagi qoldiq qiymati (tan narxida)</dt>
                  <dd className="mono">{formatSom(supplier.stockValue)}</dd>
                </div>
              </dl>
            </>
          ) : tab === "info" ? (
            <SupplierInfo supplierId={supplier.id} />
          ) : (
            <section className="sv-section yb-purchases">
              {error && <div className="alert alert-danger">{error}</div>}
              {!groups && !error && (
                <div className="empty">
                  <Loader2 className="ic sv-spin" size={22} />
                </div>
              )}
              {groups && groups.length === 0 && (
                <div className="empty">
                  <h4>Xaridlar yo‘q</h4>
                  <p>Bu yetkazib beruvchidan hali tovar kirim qilinmagan.</p>
                </div>
              )}
              {groups?.map((group) => {
                const groupDebt = group.debt > 0 || group.debtUsd > 0;
                return (
                  <div key={group.date} className="panel yb-group">
                    <div className="yb-group-h">
                      <div className="sv-cell">
                        <b>{formatDate(group.date)}</b>
                        <span>{group.products.length} xil mahsulot</span>
                      </div>
                      <div className="sv-cell sv-amount">
                        <b className="mono">{formatNumber(group.totalCost)}</b>
                        {groupDebt && (
                          <span className="badge badge-sm badge-danger mono">
                            Qarz {formatNumber(group.debt)}
                            {group.debtUsd > 0 ? ` · ${usd(group.debtUsd)}` : ""}
                          </span>
                        )}
                      </div>
                    </div>
                    <ul className="yb-lines">
                      {group.products.map((product) => (
                        <li key={product.productName}>
                          <span className="rf-ellipsis">{product.productName}</span>
                          <span className="muted">{formatNumber(product.qty)} dona</span>
                          <b className="mono">{formatNumber(product.totalCost)}</b>
                        </li>
                      ))}
                    </ul>
                    {groupDebt && (
                      <button type="button" className="btn btn-secondary btn-sm yb-group-pay" onClick={() => onPay(group.receiptIds)}>
                        Shu kunni to‘lash
                      </button>
                    )}
                  </div>
                );
              })}
            </section>
          )}
        </div>

        <div className="drawer-f yb-foot">
          <button type="button" className="btn btn-secondary btn-lg" onClick={onEdit}>
            Tahrirlash
          </button>
          <button type="button" className="btn btn-primary btn-lg" disabled={debtFree} onClick={() => onPay()}>
            <Wallet className="ic" size={18} />
            To‘lov qo‘shish
          </button>
        </div>
      </aside>
    </div>
  );
}

/* ---------- Detail drawer: card details ---------- */

function SupplierInfo({ supplierId }: { supplierId: string }) {
  const [card, setCard] = useState<SupplierCard | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/suppliers/${supplierId}`, { signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) throw new Error("Ma’lumotlarni yuklab bo‘lmadi");
        return (await res.json()) as { supplier: SupplierCard };
      })
      .then((json) => setCard(json.supplier))
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setError(err instanceof Error ? err.message : "Ma’lumotlarni yuklab bo‘lmadi");
      });
    return () => controller.abort();
  }, [supplierId]);

  if (error) return <div className="alert alert-danger">{error}</div>;
  if (!card) {
    return (
      <div className="empty">
        <Loader2 className="ic sv-spin" size={22} />
      </div>
    );
  }

  const dash = <span className="muted">—</span>;
  const phones = [card.phone, ...card.extraPhones].filter(Boolean) as string[];
  const docs = card.documents ?? [];

  return (
    <>
      <section className="sv-section">
        <div className="sv-section-h">
          <h4 className="t-overline">Asosiy</h4>
        </div>
        <dl className="sv-facts yb-info">
          <div>
            <dt>Standart ustama</dt>
            <dd className="mono">{card.markupPercent} %</dd>
          </div>
          <div>
            <dt>Telefon</dt>
            <dd className="mono yb-multi">{phones.length ? phones.map((p) => <span key={p}>{p}</span>) : dash}</dd>
          </div>
          <div className="yb-fact-wide">
            <dt>Eslatma</dt>
            <dd className="yb-pre">{card.note || dash}</dd>
          </div>
        </dl>
      </section>

      <section className="sv-section">
        <div className="sv-section-h">
          <h4 className="t-overline">Rekvizitlar</h4>
        </div>
        <dl className="sv-facts yb-info">
          <div>
            <dt>Yuridik nomi</dt>
            <dd>{card.legalName || dash}</dd>
          </div>
          <div>
            <dt>Yuridik manzil</dt>
            <dd>{card.legalAddress || dash}</dd>
          </div>
          <div>
            <dt>Mamlakat</dt>
            <dd>{card.country || dash}</dd>
          </div>
          <div>
            <dt>Bank hisob raqami</dt>
            <dd className="mono">{card.bankAccount || dash}</dd>
          </div>
          <div>
            <dt>INN</dt>
            <dd className="mono">{card.inn || dash}</dd>
          </div>
          <div>
            <dt>MFO</dt>
            <dd className="mono">{card.mfo || dash}</dd>
          </div>
        </dl>
      </section>

      <section className="sv-section">
        <div className="sv-section-h">
          <h4 className="t-overline">Hujjatlar</h4>
          <span className="t-caption">{docs.length} ta</span>
        </div>
        {docs.length === 0 ? (
          <span className="muted">Hujjat yuklanmagan</span>
        ) : (
          <ul className="yb-files">
            {docs.map((doc, index) => (
              <li className="file-row" key={`${doc.name}-${index}`}>
                <span className="file-ic">
                  <FileText className="ic" size={18} />
                </span>
                <span className="sv-cell">
                  <b className="rf-ellipsis">{doc.name}</b>
                  <span>{fileSize(doc.size)}</span>
                </span>
                <a className="btn btn-secondary btn-sm" href={doc.dataUrl} download={doc.name}>
                  <Download className="ic" size={14} />
                  Yuklab olish
                </a>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

/* ---------- Create / edit ---------- */

const COUNTRIES = [
  "O‘zbekiston",
  "Qozog‘iston",
  "Qirg‘iziston",
  "Tojikiston",
  "Turkmaniston",
  "Rossiya",
  "Xitoy",
  "Turkiya",
  "Janubiy Koreya",
  "BAA",
  "Germaniya",
  "Boshqa",
];

const DOC_TYPES = ["image/jpeg", "image/png", "application/pdf"];
const MAX_DOCS = 5;
const MAX_DOC_BYTES = 2 * 1024 * 1024;

function readFile(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

function SupplierFormDrawer({
  supplier,
  onClose,
  onSaved,
}: {
  supplier: SupplierRow | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [card, setCard] = useState<SupplierCard | null>(null);
  const [loadError, setLoadError] = useState("");
  const supplierId = supplier?.id ?? null;

  // Editing needs the whole card (the list only carries a summary and no documents).
  useEffect(() => {
    if (!supplierId) return;
    const controller = new AbortController();
    fetch(`/api/suppliers/${supplierId}`, { signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) throw new Error("Ma’lumotlarni yuklab bo‘lmadi");
        return (await res.json()) as { supplier: SupplierCard };
      })
      .then((json) => setCard(json.supplier))
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setLoadError(err instanceof Error ? err.message : "Ma’lumotlarni yuklab bo‘lmadi");
      });
    return () => controller.abort();
  }, [supplierId]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      onClose();
    }
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose]);

  return (
    <div className="sv-overlay yb-top" onClick={onClose}>
      <aside
        className="drawer yb-drawer-wide"
        role="dialog"
        aria-modal="true"
        aria-labelledby="yb-form-title"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="drawer-h">
          <div className="sv-drawer-title">
            <b id="yb-form-title">{supplier ? "Yetkazib beruvchini tahrirlash" : "Yangi yetkazib beruvchi"}</b>
          </div>
          <button type="button" className="x-btn" onClick={onClose} aria-label="Yopish">
            <X className="ic" size={18} />
          </button>
        </div>
        {supplier && !card ? (
          <div className="drawer-b">
            {loadError ? (
              <div className="alert alert-danger">{loadError}</div>
            ) : (
              <div className="empty">
                <Loader2 className="ic sv-spin" size={22} />
              </div>
            )}
          </div>
        ) : (
          <SupplierFormBody supplierId={supplierId} initial={card} onClose={onClose} onSaved={onSaved} />
        )}
      </aside>
    </div>
  );
}

function Collapse({
  id,
  title,
  count,
  open,
  onToggle,
  children,
}: {
  id: string;
  title: string;
  count: number;
  open: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}) {
  return (
    <section className={`yb-collapse${open ? " is-open" : ""}`}>
      <button type="button" className="yb-collapse-h" aria-expanded={open} aria-controls={`yb-c-${id}`} onClick={onToggle}>
        <span className="yb-collapse-t">
          <b>{title}</b>
        </span>
        {count > 0 ? (
          <span className="badge badge-sm badge-primary">{count} ta to‘ldirilgan</span>
        ) : (
          <span className="yb-collapse-opt">ixtiyoriy</span>
        )}
        <ChevronDown className="ic yb-chev" size={18} aria-hidden="true" />
      </button>
      {open && (
        <div className="yb-collapse-b" id={`yb-c-${id}`}>
          {children}
        </div>
      )}
    </section>
  );
}

function SupplierFormBody({
  supplierId,
  initial,
  onClose,
  onSaved,
}: {
  supplierId: string | null;
  initial: SupplierCard | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [name, setName] = useState(initial?.name ?? "");
  const [markup, setMarkup] = useState(initial && initial.markupPercent ? String(initial.markupPercent) : "");
  const [phones, setPhones] = useState<string[]>(() => [initial?.phone ?? "", ...(initial?.extraPhones ?? [])]);
  const [note, setNote] = useState(initial?.note ?? "");
  const [legalName, setLegalName] = useState(initial?.legalName ?? "");
  const [legalAddress, setLegalAddress] = useState(initial?.legalAddress ?? "");
  const [country, setCountry] = useState(initial?.country ?? "");
  const [bankAccount, setBankAccount] = useState(initial?.bankAccount ?? "");
  const [inn, setInn] = useState(initial?.inn ?? "");
  const [mfo, setMfo] = useState(initial?.mfo ?? "");
  const [documents, setDocuments] = useState<SupplierDocument[]>(initial?.documents ?? []);
  const [docError, setDocError] = useState("");
  const [dragging, setDragging] = useState(false);

  const [tried, setTried] = useState(false);
  const [touched, setTouched] = useState<Record<number, boolean>>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  // Optional groups start closed for a new supplier, and open when editing one that already has data in them.
  const [open, setOpen] = useState({
    extra: !!initial && (initial.markupPercent > 0 || !!initial.note),
    legal: !!initial && [initial.legalName, initial.legalAddress, initial.country, initial.bankAccount, initial.inn, initial.mfo].some(Boolean),
    docs: !!initial && (initial.documents?.length ?? 0) > 0,
  });
  const nameRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    nameRef.current?.focus();
  }, []);

  const nameError = tried && !name.trim();
  const markupNumber = markup.trim() === "" ? 0 : Number(markup.replace(",", "."));
  const markupError = !Number.isFinite(markupNumber) || markupNumber < 0 || markupNumber > 1000;
  const phoneBad = phones.map((p) => p.trim() !== "" && !isValidUzPhone(p));

  const extraCount = (markupNumber > 0 ? 1 : 0) + (note.trim() ? 1 : 0);
  const legalCount = [legalName, legalAddress, country, bankAccount, inn, mfo].filter((v) => v.trim()).length;

  function toggle(key: "extra" | "legal" | "docs") {
    setOpen((o) => ({ ...o, [key]: !o[key] }));
  }

  async function addFiles(files: FileList | File[]) {
    setDocError("");
    const next = [...documents];
    for (const file of Array.from(files)) {
      if (next.length >= MAX_DOCS) {
        setDocError(`Ko‘pi bilan ${MAX_DOCS} ta hujjat yuklash mumkin.`);
        break;
      }
      if (!DOC_TYPES.includes(file.type)) {
        setDocError(`“${file.name}” — faqat JPG, PNG yoki PDF yuklang.`);
        continue;
      }
      if (file.size > MAX_DOC_BYTES) {
        setDocError(`“${file.name}” hajmi 2 MB dan oshmasligi kerak.`);
        continue;
      }
      next.push({ name: file.name, type: file.type, size: file.size, dataUrl: await readFile(file) });
    }
    setDocuments(next);
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setTried(true);
    if (!name.trim()) {
      nameRef.current?.focus();
      return;
    }
    if (markupError) {
      setOpen((o) => ({ ...o, extra: true }));
      setTimeout(() => document.getElementById("yb-markup")?.focus(), 0);
      return;
    }
    const badPhone = phoneBad.indexOf(true);
    if (badPhone >= 0) {
      document.getElementById(`yb-phone-${badPhone}`)?.focus();
      return;
    }
    const filled = phones.map((p) => p.trim()).filter(Boolean);
    setSaving(true);
    setError("");
    const res = await fetch(supplierId ? `/api/suppliers/${supplierId}` : "/api/suppliers", {
      method: supplierId ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: name.trim(),
        phone: filled[0] ?? "",
        extraPhones: filled.slice(1),
        markupPercent: markupNumber,
        note,
        legalName,
        legalAddress,
        country,
        bankAccount,
        inn,
        mfo,
        documents,
      }),
    });
    setSaving(false);
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setError(data.error ?? "Saqlab bo‘lmadi");
      return;
    }
    onSaved();
  }

  return (
    <form className="yb-form yb-xl" onSubmit={submit} noValidate>
      <div className="drawer-b yb-form-body">
        <section className="yb-sec" id="yb-sec-main">
          <div className="yb-row yb-row-one">
            <div className="field">
              <label className="label" htmlFor="yb-name">
                Nomi <span className="req">*</span>
              </label>
              <div className={`control control-soft control-lg${nameError ? " is-error" : ""}`}>
                <input
                  id="yb-name"
                  ref={nameRef}
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  placeholder="Masalan, Artel distribyutor"
                  autoComplete="off"
                  maxLength={120}
                  aria-invalid={nameError}
                  aria-describedby={nameError ? "yb-name-error" : undefined}
                />
              </div>
              {nameError && (
                <span className="help is-error" id="yb-name-error">
                  Nomini kiriting
                </span>
              )}
            </div>
          </div>

          <div className="field">
            <span className="label" id="yb-phones-label">
              Telefon <span className="opt">ixtiyoriy</span>
            </span>
            <div className="yb-phones" role="group" aria-labelledby="yb-phones-label">
              {phones.map((phone, index) => {
                const bad = (touched[index] || tried) && phoneBad[index];
                return (
                  <div className="yb-phone-row" key={index}>
                    <div className="yb-phone-field">
                      <div className={`control control-soft control-lg${bad ? " is-error" : ""}`}>
                        <span className="yb-prefix" aria-hidden="true">+998</span>
                        <input
                          id={`yb-phone-${index}`}
                          type="tel"
                          inputMode="tel"
                          value={phone.replace(/^\+998\s?/, "")}
                          onChange={(event) =>
                            setPhones((list) => list.map((p, i) => (i === index ? formatUzLocalInput(event.target.value) : p)))
                          }
                          onBlur={() => setTouched((t) => ({ ...t, [index]: true }))}
                          placeholder="90 123 45 67"
                          maxLength={14}
                          autoComplete="off"
                          aria-label={index === 0 ? "Telefon" : `Qo‘shimcha telefon ${index}`}
                          aria-invalid={bad}
                          aria-describedby={bad ? `yb-phone-${index}-error` : undefined}
                        />
                      </div>
                      {bad && (
                        <span className="help is-error" id={`yb-phone-${index}-error`}>
                          Telefon raqamini to‘liq kiriting: +998 XX XXX XX XX
                        </span>
                      )}
                    </div>
                    {index > 0 && (
                      <button
                        type="button"
                        className="btn btn-ghost btn-icon"
                        aria-label={`Telefon ${index + 1} ni o‘chirish`}
                        onClick={() => {
                          setPhones((list) => list.filter((_, i) => i !== index));
                          setTouched({});
                        }}
                      >
                        <X className="ic" size={18} />
                      </button>
                    )}
                  </div>
                );
              })}
              {phones.length < 6 && (
                <button type="button" className="btn btn-secondary yb-add" onClick={() => setPhones((list) => [...list, ""])}>
                  <Plus className="ic" size={16} />
                  Yana bir telefon qo‘shish
                </button>
              )}
            </div>
          </div>

        </section>

        <Collapse id="extra" title="Qo‘shimcha" count={extraCount} open={open.extra} onToggle={() => toggle("extra")}>
          <div className="yb-row yb-row-one">
            <div className="field">
              <label className="label" htmlFor="yb-markup">
                Standart ustama <span className="opt">ixtiyoriy</span>
              </label>
              <div className={`control control-soft control-lg${markupError ? " is-error" : ""}`}>
                <input
                  id="yb-markup"
                  className="mono"
                  inputMode="decimal"
                  value={markup}
                  onChange={(event) => setMarkup(event.target.value.replace(/[^\d.,]/g, ""))}
                  placeholder="Ustamani kiriting"
                  autoComplete="off"
                  aria-invalid={markupError}
                  aria-describedby={markupError ? "yb-markup-error" : undefined}
                />
                <span className="addon">%</span>
              </div>
              {markupError && (
                <span className="help is-error" id="yb-markup-error">
                  Ustama 0 dan 1000 gacha bo‘lishi kerak
                </span>
              )}
            </div>
          </div>
          <div className="field">
            <label className="label" htmlFor="yb-note">
              Eslatma <span className="opt">ixtiyoriy</span>
            </label>
            <div className="control control-soft ta">
              <textarea
                id="yb-note"
                rows={4}
                maxLength={1000}
                value={note}
                onChange={(event) => setNote(event.target.value)}
                placeholder="Eslatmani kiriting"
              />
            </div>
            <span className="help yb-count">
              <span className="mono">{note.length}/1000</span>
            </span>
          </div>
        </Collapse>

        <Collapse id="legal" title="Rekvizitlar" count={legalCount} open={open.legal} onToggle={() => toggle("legal")}>
          <div className="yb-row">
            <div className="field">
              <label className="label" htmlFor="yb-legal-name">
                Kompaniyaning yuridik nomi <span className="opt">ixtiyoriy</span>
              </label>
              <div className="control control-soft control-lg">
                <input id="yb-legal-name" value={legalName} onChange={(event) => setLegalName(event.target.value)} placeholder="MChJ “…”" maxLength={160} autoComplete="off" />
              </div>
            </div>
            <div className="field">
              <label className="label" htmlFor="yb-legal-address">
                Yuridik manzil <span className="opt">ixtiyoriy</span>
              </label>
              <div className="control control-soft control-lg">
                <input id="yb-legal-address" value={legalAddress} onChange={(event) => setLegalAddress(event.target.value)} placeholder="Shahar, ko‘cha, uy" maxLength={240} autoComplete="off" />
              </div>
            </div>
          </div>
          <div className="field">
            <label className="label" htmlFor="yb-country">
              Mamlakat <span className="opt">ixtiyoriy</span>
            </label>
            <div className="control control-soft control-lg yb-select">
              <select id="yb-country" value={country} onChange={(event) => setCountry(event.target.value)}>
                <option value="">Mamlakatni tanlang</option>
                {COUNTRIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <ChevronDown className="ic" size={14} />
            </div>
          </div>
          <div className="field">
            <label className="label" htmlFor="yb-bank">
              Bank hisob raqami <span className="opt">ixtiyoriy</span>
            </label>
            <div className="control control-soft control-lg">
              <input id="yb-bank" className="mono" inputMode="numeric" value={bankAccount} onChange={(event) => setBankAccount(event.target.value.replace(/\D/g, ""))} placeholder="2020 0000 0000 0000 0000" maxLength={24} autoComplete="off" />
            </div>
          </div>
          <div className="yb-row">
            <div className="field">
              <label className="label" htmlFor="yb-inn">
                INN <span className="opt">ixtiyoriy</span>
              </label>
              <div className="control control-soft control-lg">
                <input id="yb-inn" className="mono" inputMode="numeric" value={inn} onChange={(event) => setInn(event.target.value.replace(/\D/g, ""))} placeholder="9 xonali raqam" maxLength={9} autoComplete="off" />
              </div>
            </div>
            <div className="field">
              <label className="label" htmlFor="yb-mfo">
                MFO <span className="opt">ixtiyoriy</span>
              </label>
              <div className="control control-soft control-lg">
                <input id="yb-mfo" className="mono" inputMode="numeric" value={mfo} onChange={(event) => setMfo(event.target.value.replace(/\D/g, ""))} placeholder="5 xonali raqam" maxLength={5} autoComplete="off" />
              </div>
            </div>
          </div>
        </Collapse>

        <Collapse id="docs" title="Hujjatlar" count={documents.length} open={open.docs} onToggle={() => toggle("docs")}>
          <input
            ref={fileRef}
            type="file"
            hidden
            multiple
            accept=".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf"
            onChange={(event) => {
              if (event.target.files) void addFiles(event.target.files);
              event.target.value = "";
            }}
          />
          <button
            type="button"
            className={`upload yb-drop${dragging ? " is-drag" : ""}`}
            onClick={() => fileRef.current?.click()}
            onDragOver={(event) => {
              event.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(event) => {
              event.preventDefault();
              setDragging(false);
              void addFiles(event.dataTransfer.files);
            }}
          >
            <span className="up-ic">
              <Upload className="ic" size={20} />
            </span>
            <b>Faylni bu sohaga torting</b>
            <span className="t-caption">yoki ko‘rish uchun bosing</span>
            <span className="t-caption">Hujjatni JPG, PNG yoki PDF formatida yuklang (2 MB gacha, {MAX_DOCS} tagacha)</span>
          </button>
          {docError && <span className="help is-error">{docError}</span>}
          {documents.length > 0 && (
            <ul className="yb-files">
              {documents.map((doc, index) => (
                <li className="file-row" key={`${doc.name}-${index}`}>
                  <span className="file-ic">
                    <FileText className="ic" size={18} />
                  </span>
                  <span className="sv-cell">
                    <b className="rf-ellipsis">{doc.name}</b>
                    <span>{fileSize(doc.size)}</span>
                  </span>
                  <button
                    type="button"
                    className="btn btn-ghost btn-icon"
                    aria-label={`${doc.name} ni olib tashlash`}
                    onClick={() => setDocuments((list) => list.filter((_, i) => i !== index))}
                  >
                    <X className="ic" size={18} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Collapse>

        {error && <div className="alert alert-danger">{error}</div>}
      </div>
      <div className="drawer-f yb-foot">
        <button type="button" className="btn btn-secondary btn-lg" onClick={onClose}>
          Bekor qilish
        </button>
        <button type="submit" className="btn btn-primary btn-lg" disabled={saving}>
          {saving && <Loader2 className="ic sv-spin" size={16} />}
          {supplierId ? "Saqlash" : "Yaratish"}
        </button>
      </div>
    </form>
  );
}

/* ---------- Payment ---------- */

type DebtBreakdown = { debtTotal: number; debtSom: number; debtUsd: number; debtUsdSomValue: number };

function PayDrawer({
  suppliers,
  target,
  onClose,
  onPaid,
}: {
  suppliers: SupplierRow[];
  target: PayTarget;
  onClose: () => void;
  onPaid: () => void;
}) {
  const [supplierId, setSupplierId] = useState<string | null>(target.supplierId);
  const [search, setSearch] = useState("");
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      onClose();
    }
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose]);

  const supplier = suppliers.find((s) => s.id === supplierId) ?? null;
  const q = search.trim().toLowerCase();
  const list = suppliers.filter(
    (s) => !q || s.name.toLowerCase().includes(q) || (s.phone ?? "").replace(/\D/g, "").includes(q.replace(/\D/g, "") || "\u0000")
  );

  return (
    <div className="sv-overlay yb-top" onClick={onClose}>
      <aside
        className="drawer yb-drawer-narrow"
        role="dialog"
        aria-modal="true"
        aria-labelledby="yb-pay-title"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="drawer-h">
          {supplier && !target.supplierId && (
            <button type="button" className="x-btn yb-back" onClick={() => setSupplierId(null)} aria-label="Orqaga">
              <ChevronLeft className="ic" size={18} />
            </button>
          )}
          <div className="sv-drawer-title">
            <b id="yb-pay-title">To‘lov qo‘shish</b>
            <span className="t-caption">{supplier ? supplier.name : "Yetkazib beruvchini tanlang"}</span>
          </div>
          <button type="button" className="x-btn" onClick={onClose} aria-label="Yopish">
            <X className="ic" size={18} />
          </button>
        </div>

        {supplier ? (
          <PayForm key={supplier.id} supplier={supplier} receiptIds={target.receiptIds} onClose={onClose} onPaid={onPaid} />
        ) : (
          <div className="drawer-b">
            <div className="control control-soft control-lg">
              <Search className="ic" size={16} />
              <input
                placeholder="Nomi yoki telefon"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                aria-label="Yetkazib beruvchini qidirish"
                autoFocus
              />
            </div>
            <ul className="yb-pick">
              {list.map((s) => (
                <li key={s.id}>
                  <button type="button" className="yb-pick-row" onClick={() => setSupplierId(s.id)}>
                    <span className="yb-avatar" aria-hidden="true">
                      {s.name.trim().charAt(0).toUpperCase() || "?"}
                    </span>
                    <span className="sv-cell">
                      <b>{s.name}</b>
                      <span>{s.phone ?? "Telefon yo‘q"}</span>
                    </span>
                    {hasDebt(s) ? (
                      <span className="badge badge-sm badge-danger mono">Qarz {formatNumber(s.debt)}</span>
                    ) : (
                      <span className="badge badge-sm badge-success">Qarz yo‘q</span>
                    )}
                    <ChevronRight className="ic" size={16} />
                  </button>
                </li>
              ))}
              {list.length === 0 && (
                <li className="empty">
                  <h4>Yetkazib beruvchi topilmadi</h4>
                  <p>Bunday nomdagi yetkazib beruvchilar yo‘q.</p>
                </li>
              )}
            </ul>
          </div>
        )}
      </aside>
    </div>
  );
}

function PayForm({
  supplier,
  receiptIds,
  onClose,
  onPaid,
}: {
  supplier: SupplierRow;
  receiptIds?: string[];
  onClose: () => void;
  onPaid: () => void;
}) {
  const [debt, setDebt] = useState<DebtBreakdown | null>(null);
  const [unit, setUnit] = useState<"som" | "usd">("som");
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<"CASH" | "CARD">("CASH");
  const [outsideTill, setOutsideTill] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const idsKey = receiptIds?.join(",") ?? "";

  useEffect(() => {
    const controller = new AbortController();
    const query = idsKey ? `?receiptIds=${idsKey}` : "";
    fetch(`/api/suppliers/${supplier.id}/debt${query}`, { signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) throw new Error("Qarzni yuklab bo‘lmadi");
        return (await res.json()) as DebtBreakdown;
      })
      .then((data) => {
        setDebt(data);
        const preferUsd = data.debtSom <= 0 && data.debtUsd > 0;
        setUnit(preferUsd ? "usd" : "som");
        setAmount(String(preferUsd ? data.debtUsd : data.debtSom));
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setError(err instanceof Error ? err.message : "Qarzni yuklab bo‘lmadi");
      });
    return () => controller.abort();
  }, [supplier.id, idsKey]);

  const max = unit === "usd" ? (debt?.debtUsd ?? 0) : (debt?.debtSom ?? 0);
  const value = Number(amount) || 0;
  const remaining = Math.max(0, max - value);
  const tooMuch = value > max;
  const noDebt = !!debt && debt.debtSom <= 0 && debt.debtUsd <= 0;
  const canSubmit = !!debt && value > 0 && !tooMuch && !saving;

  function money(n: number) {
    return unit === "usd" ? usd(n) : formatSom(n);
  }

  function switchUnit(next: "som" | "usd") {
    if (!debt || next === unit) return;
    setUnit(next);
    setAmount(String(next === "usd" ? debt.debtUsd : debt.debtSom));
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!canSubmit) return;
    setSaving(true);
    setError("");
    const body: Record<string, unknown> = { amount: value, method, currency: unit, outsideTill };
    if (receiptIds?.length) body.receiptIds = receiptIds;
    const res = await fetch(`/api/suppliers/${supplier.id}/pay`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    setSaving(false);
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setError(data.error ?? "To‘lovni saqlab bo‘lmadi");
      return;
    }
    onPaid();
  }

  return (
    <form className="yb-form" onSubmit={submit} noValidate>
      <div className="drawer-b">
        <div className="yb-pay-stats">
          <div className="panel">
            <span className="t-caption">To‘lov summasi</span>
            <b className="mono">{debt ? money(value) : "—"}</b>
          </div>
          <div className="panel yb-pay-left">
            <span className="t-caption">Qolgan qarz</span>
            <b className="mono">{debt ? money(tooMuch ? 0 : remaining) : "—"}</b>
          </div>
        </div>

        {noDebt && (
          <div className="alert alert-success">
            <div>
              <b>Qarz yo‘q</b>
              <p>Bu yetkazib beruvchiga to‘lanishi kerak nasiya qolmagan.</p>
            </div>
          </div>
        )}

        {debt && debt.debtSom > 0 && debt.debtUsd > 0 && (
          <div className="field">
            <span className="label">Qaysi pulda</span>
            <div className="seg yb-tabs" role="tablist" aria-label="Valyuta">
              <button type="button" role="tab" aria-selected={unit === "som"} className={unit === "som" ? "is-active" : ""} onClick={() => switchUnit("som")}>
                So‘mda · {formatNumber(debt.debtSom)}
              </button>
              <button type="button" role="tab" aria-selected={unit === "usd"} className={unit === "usd" ? "is-active" : ""} onClick={() => switchUnit("usd")}>
                Dollarda · {usd(debt.debtUsd)}
              </button>
            </div>
          </div>
        )}

        <div className="field">
          <label className="label" htmlFor="yb-amount">
            To‘lov summasi
          </label>
          <div className={`control control-soft control-lg${tooMuch ? " is-error" : ""}`}>
            <input
              id="yb-amount"
              className="mono"
              type="number"
              inputMode="decimal"
              min={0}
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              disabled={!debt || noDebt}
              aria-invalid={tooMuch}
              aria-describedby={tooMuch ? "yb-amount-error" : undefined}
            />
            <span className="addon">{unit === "usd" ? "USD" : "UZS"}</span>
          </div>
          {tooMuch && (
            <span className="help is-error" id="yb-amount-error">
              Summa qarzdan oshmasligi kerak: {money(max)}
            </span>
          )}
          <div className="yb-chips">
            <button type="button" className="btn btn-secondary btn-sm" disabled={!debt || noDebt} onClick={() => setAmount(String(Math.round((max / 2) * 100) / 100))}>
              Yarmi
            </button>
            <button type="button" className="btn btn-secondary btn-sm" disabled={!debt || noDebt} onClick={() => setAmount(String(max))}>
              Hammasi
            </button>
          </div>
        </div>

        <div className="field">
          <span className="label">To‘lov usuli</span>
          <div className="seg yb-tabs" role="tablist" aria-label="To‘lov usuli">
            <button type="button" role="tab" aria-selected={method === "CASH"} className={method === "CASH" ? "is-active" : ""} onClick={() => setMethod("CASH")}>
              Naqd
            </button>
            <button type="button" role="tab" aria-selected={method === "CARD"} className={method === "CARD" ? "is-active" : ""} onClick={() => setMethod("CARD")}>
              Karta
            </button>
          </div>
          {!outsideTill && <span className="help">To‘lov Moliya daftariga chiqim sifatida yoziladi.</span>}
        </div>

        <div className="field">
          <span className="label">{TILL_SOURCE_LABEL}</span>
          <div className="seg yb-tabs" role="tablist" aria-label={TILL_SOURCE_LABEL}>
            <button type="button" role="tab" aria-selected={!outsideTill} className={!outsideTill ? "is-active" : ""} onClick={() => setOutsideTill(false)}>
              {FROM_TILL_LABEL}
            </button>
            <button type="button" role="tab" aria-selected={outsideTill} className={outsideTill ? "is-active" : ""} onClick={() => setOutsideTill(true)}>
              {OUTSIDE_TILL_LABEL}
            </button>
          </div>
          {outsideTill && <span className="help">{OUTSIDE_TILL_HINT}</span>}
        </div>

        {error && <div className="alert alert-danger">{error}</div>}
      </div>
      <div className="drawer-f yb-foot">
        <button type="button" className="btn btn-secondary btn-lg" onClick={onClose}>
          Bekor qilish
        </button>
        <button type="submit" className="btn btn-primary btn-lg" disabled={!canSubmit}>
          {saving && <Loader2 className="ic sv-spin" size={16} />}
          To‘lash
        </button>
      </div>
    </form>
  );
}
