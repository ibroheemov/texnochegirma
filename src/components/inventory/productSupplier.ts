"use client";

import { useEffect, useState } from "react";

// Shared by the Old and New design product forms.

export const NO_STOCK_SUPPLIER_WARNING =
  "Miqdor 0 bo‘lsa, tovar beruvchi saqlanmaydi. Saqlash uchun miqdorni kiriting.";

/** The text for a saved product's read-only "Tovar beruvchi" field; null when there is no saved product. */
export function useProductSupplierLabel(productId: string | undefined) {
  const [loaded, setLoaded] = useState<{ id: string; label: string } | null>(null);

  useEffect(() => {
    if (!productId) return;
    let stale = false;
    fetch(`/api/products/${productId}/suppliers`)
      .then(async (res) => {
        if (!res.ok) throw new Error(String(res.status));
        const data = (await res.json()) as { suppliers: { name: string }[] };
        return data.suppliers.map((s) => s.name).join(", ") || "Tanlanmagan";
      })
      .catch(() => "Yuklab bo‘lmadi")
      .then((label) => {
        if (!stale) setLoaded({ id: productId, label });
      });
    return () => {
      stale = true;
    };
  }, [productId]);

  if (!productId) return null;
  return loaded?.id === productId ? loaded.label : "Yuklanmoqda…";
}
