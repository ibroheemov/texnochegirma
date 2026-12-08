"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { Product, Category, Customer } from "@prisma/client";
import { printReceipt, receiptNumber, type ReceiptSettings, type ReceiptSale } from "@/lib/receipt";
import type { SaleDraftDto } from "@/lib/saleDrafts";

export type ProductWithCategory = Product & { category: Category | null };

export type CartLine = {
  product: ProductWithCategory;
  qty: number;
  adjustment: PriceAdjustment | null;
};

export type PriceAdjustment = {
  direction: "discount" | "increase" | "set";
  unit: "percent" | "amount";
  value: number;
};

export type StatusFilter = "all" | "available" | "low" | "out" | "discount";
export type PaymentMethod = "CASH" | "CARD" | "CREDIT" | "MIXED";

export const STATUS_FILTERS: [StatusFilter, string][] = [
  ["all", "Barchasi"],
  ["available", "Mavjud"],
  ["discount", "Chegirmada"],
  ["low", "Kam qolgan"],
  ["out", "Tugagan"],
];

export type PosViewProps = {
  initialProducts: ProductWithCategory[];
  categories: Category[];
  customers: Customer[];
  employees?: { id: string; name: string }[];
  currentUserName?: string;
  enableMixedPayment?: boolean;
  customPaymentMethods?: string[];
  deferredPaymentMethods?: Record<string, boolean>;
  receipt?: ReceiptSettings;
};

/** One button of the payment-method picker: a built-in method or a store-defined custom one. */
export type PaymentOption =
  | { kind: "method"; method: PaymentMethod; label: string }
  | { kind: "custom"; name: string };

export function effectivePrice(p: Product) {
  return p.onSale && p.salePrice ? p.salePrice : p.price;
}

export function cartUnitPrice(line: CartLine) {
  const basePrice = effectivePrice(line.product);
  if (!line.adjustment) return basePrice;
  if (line.adjustment.direction === "set") return Math.max(0, Math.round(line.adjustment.value));
  const adjustment =
    line.adjustment.unit === "percent" ? (basePrice * line.adjustment.value) / 100 : line.adjustment.value;
  return Math.round(Math.max(0, basePrice + (line.adjustment.direction === "discount" ? -adjustment : adjustment)));
}

const today = () => new Date().toISOString().slice(0, 10);
const defaultDueDate = () => new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);

/**
 * Everything the Kassa sale does: product search, cart, customer, delivery, payment, order discount, checkout and
 * postponed sales ("Kechiktirish"). The desktop and phone layouts both render from this one hook.
 */
export function usePosSale({
  initialProducts,
  customers,
  employees,
  currentUserName,
  enableMixedPayment = true,
  customPaymentMethods = [],
  deferredPaymentMethods = {},
  receipt,
}: PosViewProps) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<StatusFilter>("available");
  const [categoryId, setCategoryId] = useState<string | undefined>(undefined);
  const [products, setProducts] = useState(initialProducts);
  const [loading, setLoading] = useState(false);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [employeeId, setEmployeeId] = useState("");
  const [customerMode, setCustomerMode] = useState<"existing" | "new">("existing");
  const [customerId, setCustomerId] = useState<string>("");
  const [customerSearch, setCustomerSearch] = useState("");
  const [customerDropdownOpen, setCustomerDropdownOpen] = useState(false);
  const [newCustomerName, setNewCustomerName] = useState("");
  const [newCustomerPhone, setNewCustomerPhone] = useState("");
  const [newCustomerAddress, setNewCustomerAddress] = useState("");
  const [newCustomerNote, setNewCustomerNote] = useState("");
  const [needsDelivery, setNeedsDelivery] = useState(false);
  const [deliveryAddress, setDeliveryAddress] = useState("");
  const [deliveryDate, setDeliveryDate] = useState("");
  const [deliveryTime, setDeliveryTime] = useState("");
  const [method, setMethod] = useState<PaymentMethod>("CASH");
  const [discountValue, setDiscountValue] = useState(0);
  const [discountUnit, setDiscountUnit] = useState<"percent" | "amount">("percent");
  const [mixedCash, setMixedCash] = useState(0);
  const [mixedCard, setMixedCard] = useState(0);
  const [mixedCredit, setMixedCredit] = useState(0);
  const [mixedCustomAmounts, setMixedCustomAmounts] = useState<Record<string, number>>({});
  const [mixedModalOpen, setMixedModalOpen] = useState(false);
  const [standaloneCustomMethod, setStandaloneCustomMethod] = useState<string | null>(null);
  const [settlementDate, setSettlementDate] = useState("");
  const [dueDate, setDueDate] = useState(defaultDueDate);
  const [settlementNote, setSettlementNote] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [lightboxProduct, setLightboxProduct] = useState<ProductWithCategory | null>(null);
  const [lightboxIndex, setLightboxIndex] = useState(0);
  const [lastSale, setLastSale] = useState<ReceiptSale | null>(null);
  const [receiptPreviewOpen, setReceiptPreviewOpen] = useState(false);

  // Postponed sales ("Kechiktirish"), shared by everyone in the branch.
  const [drafts, setDrafts] = useState<SaleDraftDto[]>([]);
  const [draftsLoading, setDraftsLoading] = useState(false);
  const [draftsOpen, setDraftsOpen] = useState(false);
  const [postponeOpen, setPostponeOpen] = useState(false);
  /** The postponed sale currently loaded in the cart: removed when it is sold, updated when postponed again. */
  const [activeDraftId, setActiveDraftId] = useState<string | null>(null);

  const productParams = useCallback(() => {
    const params = new URLSearchParams();
    if (query) params.set("q", query);
    if (status !== "all") params.set("status", status);
    if (categoryId) params.set("categoryId", categoryId);
    return params;
  }, [query, status, categoryId]);

  useEffect(() => {
    const t = setTimeout(async () => {
      setLoading(true);
      const res = await fetch(`/api/products?${productParams().toString()}`);
      const data = await res.json();
      setProducts(data.products ?? []);
      setLoading(false);
    }, 250);
    return () => clearTimeout(t);
  }, [productParams]);

  const refreshDrafts = useCallback(async () => {
    setDraftsLoading(true);
    try {
      const res = await fetch("/api/sale-drafts", { cache: "no-store" });
      if (res.ok) setDrafts(((await res.json()) as { drafts: SaleDraftDto[] }).drafts);
    } catch {
      /* offline: keep the last list */
    } finally {
      setDraftsLoading(false);
    }
  }, []);

  useEffect(() => {
    // Deferred so the first load does not set state inside the effect body.
    const timer = setTimeout(() => void refreshDrafts(), 0);
    return () => clearTimeout(timer);
  }, [refreshDrafts]);

  const sortedProducts = useMemo(
    () => [...products].sort((a, b) => (a.onSale === b.onSale ? 0 : a.onSale ? -1 : 1)),
    [products]
  );

  function addToCart(product: ProductWithCategory) {
    if (product.stock <= 0) return;
    setCart((prev) => {
      const existing = prev.find((l) => l.product.id === product.id);
      if (existing) {
        if (existing.qty >= product.stock) return prev;
        return prev.map((l) => (l.product.id === product.id ? { ...l, qty: l.qty + 1 } : l));
      }
      return [...prev, { product, qty: 1, adjustment: null }];
    });
  }

  function updatePriceAdjustment(productId: string, adjustment: PriceAdjustment | null) {
    const normalizedAdjustment = adjustment
      ? {
          ...adjustment,
          value: Math.min(
            adjustment.direction === "discount" && adjustment.unit === "percent" ? 100 : Infinity,
            Number.isFinite(adjustment.value) ? Math.max(0, adjustment.value) : 0
          ),
        }
      : null;
    setCart((prev) =>
      prev.map((line) => (line.product.id === productId ? { ...line, adjustment: normalizedAdjustment } : line))
    );
  }

  function changeQty(productId: string, delta: number) {
    setCart((prev) =>
      prev
        .map((l) =>
          l.product.id === productId ? { ...l, qty: Math.min(l.product.stock, Math.max(0, l.qty + delta)) } : l
        )
        .filter((l) => l.qty > 0)
    );
  }

  /** Typed quantity: clamped to 1..stock (removing a line is a separate action). */
  function setQty(productId: string, qty: number) {
    setCart((prev) =>
      prev.map((l) =>
        l.product.id === productId
          ? { ...l, qty: Math.min(l.product.stock, Math.max(1, Math.round(qty) || 1)) }
          : l
      )
    );
  }

  function removeLine(productId: string) {
    setCart((prev) => prev.filter((l) => l.product.id !== productId));
  }

  const handleScanned = useCallback(
    async (code: string) => {
      setScannerOpen(false);
      setError("");
      const match = products.find((p) => p.sku.toLowerCase() === code.toLowerCase());
      if (match) {
        addToCart(match);
        return;
      }
      const res = await fetch(`/api/products?q=${encodeURIComponent(code)}&take=1`);
      const data = await res.json();
      const found = (data.products ?? [])[0];
      if (found && found.sku.toLowerCase() === code.toLowerCase()) {
        addToCart(found);
      } else {
        setError(`"${code}" kodli mahsulot topilmadi`);
      }
    },
    [products]
  );

  const qtyInCart = useMemo(() => new Map(cart.map((l) => [l.product.id, l.qty])), [cart]);
  const subtotal = useMemo(() => cart.reduce((sum, l) => sum + cartUnitPrice(l) * l.qty, 0), [cart]);
  const discountAmount = Math.min(
    subtotal,
    Math.round(
      discountUnit === "percent"
        ? (subtotal * Math.min(100, Math.max(0, discountValue))) / 100
        : Math.max(0, discountValue)
    )
  );
  const total = Math.max(0, subtotal - discountAmount);
  const totalQty = useMemo(() => cart.reduce((sum, l) => sum + l.qty, 0), [cart]);

  const mixedCustomTotal = useMemo(
    () => Object.values(mixedCustomAmounts).reduce((s, v) => s + v, 0),
    [mixedCustomAmounts]
  );
  const mixedEntered = mixedCash + mixedCard + mixedCredit + mixedCustomTotal;
  const paymentMismatch = method === "MIXED" && !standaloneCustomMethod && mixedEntered !== total;

  const hasDeferredSelection = standaloneCustomMethod
    ? standaloneCustomMethod in deferredPaymentMethods
    : method === "MIXED" &&
      customPaymentMethods.some((m) => m in deferredPaymentMethods && (mixedCustomAmounts[m] ?? 0) > 0);
  const needsDueDate = (method === "CREDIT" || (method === "MIXED" && mixedCredit > 0)) && !standaloneCustomMethod;

  const selectedCustomer = useMemo(
    () => customers.find((c) => c.id === customerId) ?? null,
    [customers, customerId]
  );
  const customerInfoMissing = customerMode === "existing" ? !customerId : !newCustomerName.trim();
  const filteredCustomers = useMemo(() => {
    const q = customerSearch.trim().toLowerCase();
    if (!q) return customers.slice(0, 8);
    return customers
      .filter((c) => c.name.toLowerCase().includes(q) || c.phone?.toLowerCase().includes(q))
      .slice(0, 8);
  }, [customers, customerSearch]);

  const paymentOptions: PaymentOption[] = [
    { kind: "method", method: "CASH", label: "Naqd" },
    { kind: "method", method: "CARD", label: "Karta" },
    { kind: "method", method: "CREDIT", label: "Nasiya" },
    ...customPaymentMethods.map((name) => ({ kind: "custom" as const, name })),
    ...(enableMixedPayment ? [{ kind: "method" as const, method: "MIXED" as PaymentMethod, label: "Aralash" }] : []),
  ];

  function isPaymentActive(option: PaymentOption) {
    return option.kind === "custom"
      ? standaloneCustomMethod === option.name
      : method === option.method && !standaloneCustomMethod;
  }

  function choosePayment(option: PaymentOption) {
    if (option.kind === "custom") {
      setStandaloneCustomMethod(option.name);
      setMethod("MIXED");
    } else {
      setStandaloneCustomMethod(null);
      setMethod(option.method);
      if (option.method === "MIXED") setMixedModalOpen(true);
    }
  }

  function setNeedsDeliveryWithAddress(checked: boolean) {
    setNeedsDelivery(checked);
    if (checked && !deliveryAddress) {
      setDeliveryAddress((customerMode === "existing" ? selectedCustomer?.address : newCustomerAddress) || "");
    }
  }

  /** Why "To'lov qilish" is disabled, or null when the sale can go through. */
  const blocker: string | null =
    cart.length === 0
      ? "Savatcha bo'sh"
      : customerInfoMissing
        ? customerMode === "existing"
          ? "Mijozni tanlang"
          : "Mijoz ismini kiriting"
        : paymentMismatch
          ? "Aralash to'lov summalari jami summaga teng emas"
          : hasDeferredSelection && !settlementDate
            ? "Pul kelish sanasini tanlang"
            : null;

  // Back to an empty sale: cart, customer, discount, delivery and payment choices.
  function resetSale() {
    setCart([]);
    setDiscountValue(0);
    setDiscountUnit("percent");
    setCustomerMode("existing");
    setCustomerId("");
    setCustomerSearch("");
    setNewCustomerName("");
    setNewCustomerPhone("");
    setNewCustomerAddress("");
    setNewCustomerNote("");
    setNeedsDelivery(false);
    setDeliveryAddress("");
    setDeliveryDate("");
    setDeliveryTime("");
    setMethod("CASH");
    setMixedCash(0);
    setMixedCard(0);
    setMixedCredit(0);
    setMixedCustomAmounts({});
    setStandaloneCustomMethod(null);
    setSettlementDate("");
    setDueDate(defaultDueDate());
    setSettlementNote("");
    setActiveDraftId(null);
  }

  async function reloadProducts() {
    const refreshed = await fetch(`/api/products?${productParams().toString()}`);
    const refreshedData = await refreshed.json();
    setProducts(refreshedData.products ?? []);
  }

  /** Resolves true when the sale was saved. */
  async function checkout(): Promise<boolean> {
    setError("");
    if (!cart.length) {
      setError("Savatcha bo'sh");
      return false;
    }
    if (customerMode === "existing" && !customerId) {
      setError("Mijozni tanlang");
      return false;
    }
    if (customerMode === "new" && !newCustomerName.trim()) {
      setError("Mijoz ismini kiriting");
      return false;
    }
    if (needsDelivery && (!deliveryDate || !deliveryTime)) {
      setError("Yetkazib berish sanasi va vaqtini tanlang");
      return false;
    }
    // Checked before a new customer is created, so a rejected sale leaves no stray customer behind.
    if (paymentMismatch) {
      setError("Aralash to'lov summalari jami summaga teng bo'lishi kerak");
      return false;
    }
    if (hasDeferredSelection && !settlementDate) {
      setError("Pul kelish sanasini tanlang");
      return false;
    }
    setSubmitting(true);

    try {
      let resolvedCustomerId = customerId || undefined;
      if (customerMode === "new" && newCustomerName.trim()) {
        const customerRes = await fetch("/api/customers", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: newCustomerName.trim(),
            phone: newCustomerPhone.trim(),
            address: newCustomerAddress.trim(),
            note: newCustomerNote.trim(),
          }),
        });
        const customerData = await customerRes.json();
        if (!customerRes.ok) {
          setError(customerData.error ?? "Mijozni saqlab bo'lmadi");
          return false;
        }
        resolvedCustomerId = customerData.customer.id;
      }

      const cashAmount = standaloneCustomMethod ? 0 : method === "CASH" ? total : method === "MIXED" ? mixedCash : 0;
      const cardAmount = standaloneCustomMethod ? 0 : method === "CARD" ? total : method === "MIXED" ? mixedCard : 0;
      const creditAmount =
        standaloneCustomMethod ? 0 : method === "CREDIT" ? total : method === "MIXED" ? mixedCredit : 0;
      const customAmounts = standaloneCustomMethod
        ? { [standaloneCustomMethod]: total }
        : method === "MIXED"
          ? mixedCustomAmounts
          : {};

      const res = await fetch("/api/sales", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: cart.map((l) => ({ productId: l.product.id, qty: l.qty, unitPrice: cartUnitPrice(l) })),
          discountAmount,
          paymentMethod: standaloneCustomMethod ? "CUSTOM" : method,
          customerId: resolvedCustomerId,
          employeeId: employeeId || undefined,
          cashAmount,
          cardAmount,
          creditAmount,
          customAmounts,
          needsDelivery,
          deliveryAddress: deliveryAddress.trim(),
          // ISO with the browser's UTC offset: a bare local time would be read in the server's time zone.
          deliveryDate: needsDelivery ? new Date(`${deliveryDate}T${deliveryTime}`).toISOString() : undefined,
          settlementDate: hasDeferredSelection ? settlementDate : undefined,
          dueDate: creditAmount > 0 ? dueDate : undefined,
          settlementNote: hasDeferredSelection ? settlementNote.trim() : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Xatolik yuz berdi");
        return false;
      }
      const completedSale: ReceiptSale = {
        items: cart.map((l) => ({ name: l.product.name, qty: l.qty, price: cartUnitPrice(l) })),
        total,
        discountAmount,
        method: standaloneCustomMethod ?? method,
        customerName: customerMode === "new" ? newCustomerName.trim() || null : selectedCustomer?.name ?? null,
        createdAt: new Date(),
        number: typeof data.saleId === "string" ? receiptNumber(data.saleId) : undefined,
        soldByName: employees?.find((e) => e.id === employeeId)?.name ?? currentUserName ?? null,
        cashierName: currentUserName ?? null,
      };
      setLastSale(completedSale);
      if (receipt?.autoPrint) void printReceipt(completedSale, receipt);

      // A resumed postponed sale is now sold: take it off the list.
      if (activeDraftId) {
        void fetch(`/api/sale-drafts/${activeDraftId}`, { method: "DELETE" })
          .catch(() => undefined)
          .then(() => refreshDrafts());
      }
      resetSale();
      setSuccess(true);
      setTimeout(() => setSuccess(false), 15000);
      router.refresh();
      await reloadProducts();
      return true;
    } finally {
      setSubmitting(false);
    }
  }

  /** "Kechiktirish": saves the cart as a postponed sale until `expiresAt`, then starts an empty sale. */
  async function postponeSale(expiresAt: string, note: string) {
    if (!cart.length) throw new Error("Savatcha bo'sh");
    const snapshot = {
      items: cart.map((l) => ({ productId: l.product.id, qty: l.qty, adjustment: l.adjustment })),
      total,
      discountValue,
      discountUnit,
      customerId: customerMode === "existing" && customerId ? customerId : null,
      employeeId: employeeId || null,
    };
    const json = (body: unknown) => ({
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const fail = async (res: Response, fallback: string) => {
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(data.error ?? fallback);
    };

    let id = activeDraftId;
    if (id) {
      const res = await fetch(`/api/sale-drafts/${id}`, { method: "PATCH", ...json(snapshot) });
      if (res.status === 404) id = null;
      else if (!res.ok) await fail(res, "Kechiktirib bo'lmadi");
    }
    if (!id) {
      const res = await fetch("/api/sale-drafts", { method: "POST", ...json(snapshot) });
      if (!res.ok) await fail(res, "Kechiktirib bo'lmadi");
      id = ((await res.json()) as { id: string }).id;
    }
    const res = await fetch(`/api/sale-drafts/${id}`, { method: "PATCH", ...json({ postpone: { expiresAt, note } }) });
    if (!res.ok) await fail(res, "Kechiktirib bo'lmadi");
    resetSale();
    setError("");
    await refreshDrafts();
  }

  /** Loads a postponed sale into the cart. Replaces what is in the cart now. */
  async function resumeDraft(draft: SaleDraftDto) {
    const lines = draft.lines
      .map((line) => ({ ...line, qty: Math.min(line.qty, line.product.stock) }))
      .filter((line) => line.qty > 0);
    resetSale();
    // itemCount is the saved number of units: fewer loaded means products ran out or were deleted.
    const loadedQty = lines.reduce((sum, line) => sum + line.qty, 0);
    setError(
      loadedQty < draft.itemCount
        ? "Ayrim tovarlar omborda qolmagan yoki o'chirilgan, ular savatga to'liq qo'shilmadi"
        : ""
    );
    setCart(lines);
    setDiscountValue(draft.discountValue);
    setDiscountUnit(draft.discountUnit);
    setCustomerId(draft.customerId ?? "");
    setEmployeeId(draft.employeeId ?? "");
    setActiveDraftId(draft.id);
    await fetch(`/api/sale-drafts/${draft.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ resume: true }),
    }).catch(() => undefined);
    await refreshDrafts();
  }

  async function deleteDraft(id: string) {
    if (activeDraftId === id) setActiveDraftId(null);
    await fetch(`/api/sale-drafts/${id}`, { method: "DELETE" }).catch(() => undefined);
    await refreshDrafts();
  }

  /** Drafts waiting in the list (the one loaded in the cart is not counted). */
  const waitingDrafts = drafts.filter((d) => d.id !== activeDraftId);

  return {
    // catalogue
    query, setQuery, status, setStatus, categoryId, setCategoryId,
    products, sortedProducts, loading,
    // cart
    cart, qtyInCart, addToCart, changeQty, setQty, removeLine, updatePriceAdjustment, clearCart: () => setCart([]),
    subtotal, discountAmount, total, totalQty,
    discountValue, setDiscountValue, discountUnit, setDiscountUnit,
    // seller and customer
    employees, currentUserName, employeeId, setEmployeeId,
    customers, customerMode, setCustomerMode, customerId, setCustomerId,
    customerSearch, setCustomerSearch, customerDropdownOpen, setCustomerDropdownOpen,
    newCustomerName, setNewCustomerName, newCustomerPhone, setNewCustomerPhone,
    newCustomerAddress, setNewCustomerAddress, newCustomerNote, setNewCustomerNote,
    selectedCustomer, customerInfoMissing, filteredCustomers,
    // delivery
    needsDelivery, setNeedsDelivery: setNeedsDeliveryWithAddress,
    deliveryAddress, setDeliveryAddress, deliveryDate, setDeliveryDate, deliveryTime, setDeliveryTime,
    // payment
    method, standaloneCustomMethod, paymentOptions, isPaymentActive, choosePayment,
    deferredPaymentMethods, customPaymentMethods,
    mixedCash, setMixedCash, mixedCard, setMixedCard, mixedCredit, setMixedCredit,
    mixedCustomAmounts, setMixedCustomAmounts, mixedEntered, mixedModalOpen, setMixedModalOpen,
    paymentMismatch, hasDeferredSelection, needsDueDate,
    settlementDate, setSettlementDate, settlementNote, setSettlementNote, dueDate, setDueDate,
    // checkout
    error, setError, success, setSuccess, submitting, blocker, checkout, lastSale, receipt,
    receiptPreviewOpen, setReceiptPreviewOpen,
    // scanner and photos
    scannerOpen, setScannerOpen, handleScanned,
    lightboxProduct, setLightboxProduct, lightboxIndex, setLightboxIndex,
    // postponed sales
    drafts, waitingDrafts, draftsLoading, refreshDrafts, draftsOpen, setDraftsOpen, postponeOpen, setPostponeOpen,
    activeDraftId, postponeSale, resumeDraft, deleteDraft,
    today,
  };
}

export type PosSale = ReturnType<typeof usePosSale>;
