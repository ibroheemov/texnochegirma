"use client";

import { useEffect, useRef, useState } from "react";
import type { Category, Product } from "@prisma/client";
import { Camera, Plus, ScanBarcode, Sparkles, Tag, Truck, Upload, X } from "lucide-react";
import { ProductImage } from "@/components/ui/ProductImage";
import { BarcodeScannerModal } from "@/components/pos/BarcodeScannerModal";
import { CameraCaptureModal } from "@/components/inventory/CameraCaptureModal";
import { LegacyScope } from "../LegacyScope";
import { GroupedInput } from "../GroupedInput";
import { RfDrawer, RfField, RfModal, RfSegment, RfSelect } from "../RfModal";
import { RfTillSource } from "../RfTillSource";
import "./ombor-modals.css";
import { imageFileToDataUrl } from "@/lib/resizeImage";
import { NO_STOCK_SUPPLIER_WARNING, useProductSupplierLabel } from "@/components/inventory/productSupplier";

// In-store EAN-13: the "20" prefix is reserved for store-internal codes, so it can't clash with a real
// manufacturer barcode. 10 random digits, then the standard check digit.
function generateBarcode() {
  const bytes = crypto.getRandomValues(new Uint8Array(10));
  const body = "20" + Array.from(bytes, (b) => b % 10).join("");
  const sum = body.split("").reduce((acc, d, i) => acc + Number(d) * (i % 2 === 0 ? 1 : 3), 0);
  return body + ((10 - (sum % 10)) % 10);
}

type Supplier = { id: string; name: string; phone: string | null };
type UnitOption = "dona" | "litr" | "kg" | "metr";
type PaymentMethod = "CASH" | "CARD" | "CREDIT";

// New design version of the Old ProductFormModal, as one drawer with a single step. Optional groups start
// closed; name, barcode, cost, price and quantity are required. Same /api/products payloads.
// The camera barcode scanner and photo capture stay the Old full-screen camera views.
export function OmborProductFormModal({
  open,
  onClose,
  onSaved,
  categories,
  product,
}: {
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
  categories: Category[];
  product?: Product | null;
}) {
  // Mounted only while open, so every opening starts with fresh state.
  if (!open) return null;
  return (
    <ProductForm
      key={product?.id ?? "new"}
      onClose={onClose}
      onSaved={onSaved}
      categories={categories}
      product={product}
    />
  );
}

function ProductForm({
  onClose,
  onSaved,
  categories,
  product,
}: {
  onClose: () => void;
  onSaved: () => void;
  categories: Category[];
  product?: Product | null;
}) {
  const isEdit = Boolean(product);
  // A dollar-pegged product (usdRate set) shows its cost back in USD, so editing keeps the peg.
  const pegRate = product?.usdRate ?? null;

  const [scannerOpen, setScannerOpen] = useState(false);

  const [name, setName] = useState(product?.name ?? "");
  const [sku, setSku] = useState(product?.sku ?? "");
  const [price, setPrice] = useState(product ? String(product.price) : "");
  const [costPrice, setCostPrice] = useState(
    pegRate && product
      ? String(Math.round((product.costPrice / pegRate) * 100) / 100)
      : product
        ? String(product.costPrice)
        : "",
  );
  const [currency, setCurrency] = useState<"SOM" | "USD">(pegRate ? "USD" : "SOM");
  const [usdRateInput, setUsdRateInput] = useState(pegRate ? String(pegRate) : "");
  const [usdRateHint, setUsdRateHint] = useState("");
  const [stock, setStock] = useState(product ? String(product.stock) : "");
  const [unit, setUnit] = useState<UnitOption>((product?.unit as UnitOption) ?? "dona");
  const [lowStockAt, setLowStockAt] = useState(product ? String(product.lowStockAt) : "3");
  const [categoryId, setCategoryId] = useState(product?.categoryId ?? "");
  const [categoryList, setCategoryList] = useState<Category[]>(categories);
  const [newCategoryModalOpen, setNewCategoryModalOpen] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState("");
  const [savingCategory, setSavingCategory] = useState(false);
  const [categoryError, setCategoryError] = useState("");
  const [images, setImages] = useState<string[]>(() =>
    Array.isArray(product?.images) && product.images.length
      ? (product.images as string[])
      : product?.imageUrl
        ? [product.imageUrl]
        : [],
  );
  const [cameraOpen, setCameraOpen] = useState(false);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [supplierId, setSupplierId] = useState("");
  const [newSupplierModalOpen, setNewSupplierModalOpen] = useState(false);
  const [newSupplierName, setNewSupplierName] = useState("");
  const [newSupplierPhone, setNewSupplierPhone] = useState("");
  const [savingSupplier, setSavingSupplier] = useState(false);
  const [supplierError, setSupplierError] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("CASH");
  const [outsideTill, setOutsideTill] = useState(false);
  // No longer edited here (discounts are set from the product list menu); kept so saving an edit leaves them as they were.
  const [barcodePrice] = useState(product?.barcodePrice != null ? String(product.barcodePrice) : "");
  const [onSale] = useState(product?.onSale ?? false);
  const [salePrice] = useState(product?.salePrice != null ? String(product.salePrice) : "");
  const [error, setError] = useState("");
  const [tried, setTried] = useState(false);
  const [saving, setSaving] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const supplierLabel = useProductSupplierLabel(product?.id);

  useEffect(() => {
    fetch("/api/suppliers")
      .then((r) => r.json())
      .then((d) => setSuppliers(d.suppliers ?? []))
      .catch(() => {});
    // Live CBU rate (falls back to the store's manual rate).
    fetch("/api/usd-rate")
      .then((r) => r.json())
      .then((d) => {
        const info = d.rate as {
          rate: number;
          source: "telegram" | "cbu" | "manual";
          date?: string;
        } | null;
        if (!info) return;
        setUsdRateInput((prev) => prev || String(info.rate));
        setUsdRateHint(
          info.source === "cbu"
            ? `CBU kursi (${info.date})`
            : info.source === "telegram"
              ? "Bozor kursi (Telegram)"
              : "Qo'lda kiritilgan kurs",
        );
      })
      .catch(() => {});
  }, []);

  function handleScanned(code: string) {
    setSku(code);
    setScannerOpen(false);
  }

  function pickImages(files: FileList) {
    Array.from(files).forEach((file) => {
      void imageFileToDataUrl(file).then((dataUrl) => setImages((prev) => [...prev, dataUrl]));
    });
  }

  function removeImage(index: number) {
    setImages((prev) => prev.filter((_, i) => i !== index));
  }

  async function addCategory() {
    const trimmed = newCategoryName.trim();
    if (!trimmed) return;
    setSavingCategory(true);
    setCategoryError("");
    const res = await fetch("/api/categories", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: trimmed }),
    });
    const data = await res.json().catch(() => ({}));
    setSavingCategory(false);
    if (!res.ok) {
      setCategoryError(data.error ?? "Xatolik yuz berdi");
      return;
    }
    setCategoryList((prev) => [...prev, data.category].sort((a, b) => a.name.localeCompare(b.name)));
    setCategoryId(data.category.id);
    setNewCategoryName("");
    setNewCategoryModalOpen(false);
  }

  async function addSupplier() {
    const trimmed = newSupplierName.trim();
    if (!trimmed) return;
    setSavingSupplier(true);
    setSupplierError("");
    const res = await fetch("/api/suppliers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: trimmed,
        phone: newSupplierPhone.trim() || undefined,
      }),
    });
    const data = await res.json().catch(() => ({}));
    setSavingSupplier(false);
    if (!res.ok) {
      setSupplierError(data.error ?? "Xatolik yuz berdi");
      return;
    }
    setSuppliers((prev) => [...prev, data.supplier].sort((a, b) => a.name.localeCompare(b.name)));
    setSupplierId(data.supplier.id);
    setNewSupplierName("");
    setNewSupplierPhone("");
    setNewSupplierModalOpen(false);
  }

  const parsedUsdRate = Number(usdRateInput || 0);
  const effectiveCostPrice =
    currency === "USD" && parsedUsdRate > 0
      ? Math.round(Number(costPrice || 0) * parsedUsdRate)
      : Number(costPrice || 0);

  const filled = (value: string) => value.trim() !== "";
  const missing = {
    name: !name.trim(),
    sku: !sku.trim(),
    cost: !filled(costPrice),
    price: !filled(price),
    stock: !filled(stock),
    rate: currency === "USD" && !(parsedUsdRate > 0),
  };
  const showErr = (bad: boolean) => (tried && bad ? "Kiriting" : undefined);

  async function save() {
    setError("");
    setTried(true);
    if (missing.name || missing.sku || missing.cost || missing.price || missing.stock || missing.rate) {
      return;
    }
    setSaving(true);
    const payload = {
      name: name.trim(),
      sku: sku.trim(),
      price,
      costPrice: effectiveCostPrice,
      stock,
      unit,
      lowStockAt,
      categoryId,
      images,
      barcodePrice: barcodePrice || null,
      onSale,
      salePrice: onSale ? salePrice : null,
      // Sent on create and edit, so switching a product into or out of Dollar mode takes effect.
      currency: currency === "USD" ? "usd" : "som",
      usdRate: currency === "USD" ? parsedUsdRate : null,
      ...(isEdit
        ? {}
        : {
            supplierId: supplierId || undefined,
            paymentMethod,
            outsideTill,
            costUsd: currency === "USD" ? Number(costPrice || 0) : undefined,
          }),
    };
    const res = await fetch(product ? `/api/products/${product.id}` : "/api/products", {
      method: product ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    setSaving(false);
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setError(data.error ?? "Xatolik yuz berdi");
      return;
    }
    onSaved();
    onClose();
  }

  function num(value: string, set: (v: string) => void, addon?: string, extra?: { step?: string; invalid?: boolean }) {
    return (
      <span className={`control${tried && extra?.invalid ? " is-error" : ""}`}>
        <GroupedInput value={value} onChange={set} decimal={Boolean(extra?.step)} />
        {addon && <span className="addon">{addon}</span>}
      </span>
    );
  }

  const detailsStep = (
    <RfDrawer
      onClose={onClose}
      busy={saving || cameraOpen}
      onSubmit={save}
      title={isEdit ? "Mahsulotni tahrirlash" : "Yangi tovar"}
      width={640}
      className="rfm-xl"
      footer={
        <>
          <button type="button" className="btn btn-secondary btn-lg" onClick={onClose} disabled={saving}>
            Bekor qilish
          </button>
          <button type="submit" className={`btn btn-primary btn-lg${saving ? " is-loading" : ""}`} disabled={saving}>
            {isEdit ? "Saqlash" : "Yaratish"}
          </button>
        </>
      }
    >
      <RfField label="Rasmlar" optional group>
        <div className="om-pf-photos">
          {images.length > 0 && (
            <div className="om-pf-images">
              {images.map((img, idx) => (
                <div key={idx} className="om-pf-thumb">
                  <LegacyScope>
                    <ProductImage src={img} name={name || "?"} className="om-pf-thumb-img" />
                  </LegacyScope>
                  <button
                    type="button"
                    className="om-pf-thumb-x"
                    onClick={() => removeImage(idx)}
                    aria-label={`${idx + 1}-rasmni olib tashlash`}
                  >
                    <X className="ic" size={12} strokeWidth={3} />
                  </button>
                </div>
              ))}
            </div>
          )}
          <div className="om-pf-photo-actions">
            <button type="button" className="om-pf-action" onClick={() => fileRef.current?.click()}>
              <Upload className="ic" size={20} />
              <span>Rasm yuklash</span>
            </button>
            <button type="button" className="om-pf-action" onClick={() => setCameraOpen(true)}>
              <Camera className="ic" size={20} />
              <span>Kamera</span>
            </button>
          </div>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            multiple
            className="sr"
            tabIndex={-1}
            onChange={(event) => {
              if (event.target.files?.length) pickImages(event.target.files);
              event.target.value = "";
            }}
          />
        </div>
      </RfField>

      <RfField label="Tovar nomi" required error={showErr(missing.name)}>
        <span className={`control${tried && missing.name ? " is-error" : ""}`}>
          <input
            autoFocus
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Masalan: Dazmol Beltop 3502"
          />
        </span>
      </RfField>

      <RfField label="Shtrix kod" required error={showErr(missing.sku)}>
        <span className={`control${tried && missing.sku ? " is-error" : ""}`}>
          <input
            className="mono"
            value={sku}
            onChange={(event) => setSku(event.target.value)}
            placeholder="Masalan: 010102000226"
          />
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            onClick={() => setSku(generateBarcode())}
            aria-label="Kod yaratish"
            title="Avtomatik shtrix kod yaratish"
          >
            <Sparkles className="ic" size={20} />
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            onClick={() => setScannerOpen(true)}
            aria-label="Skanerlash"
            title="Kamera bilan skanerlash"
          >
            <ScanBarcode className="ic" size={20} />
          </button>
        </span>
      </RfField>

      <div className="rfm-grid-2">
        <RfField label={currency === "USD" ? "Tan narxi ($)" : "Tan narxi"} required error={showErr(missing.cost)}>
          {num(costPrice, setCostPrice, currency === "USD" ? "$" : "so‘m", {
            step: currency === "USD" ? "any" : undefined,
            invalid: missing.cost,
          })}
        </RfField>
        <RfField label="Sotish narxi" required error={showErr(missing.price)}>
          {num(price, setPrice, "so‘m", { invalid: missing.price })}
        </RfField>
      </div>

      <RfField label="Narx valyutasi (tan narxi uchun)" group>
        <RfSegment
          value={currency}
          onChange={setCurrency}
          ariaLabel="Narx valyutasi"
          options={[
            ["SOM", "So‘m"],
            ["USD", "Dollar"],
          ]}
        />
      </RfField>

      {currency === "USD" && (
        <div className="rfm-grid-2">
          <RfField label="Kurs (1$ = ? so‘m)" help={usdRateHint || undefined} error={showErr(missing.rate)}>
            {num(usdRateInput, setUsdRateInput, undefined, { step: "any", invalid: missing.rate })}
          </RfField>
          <RfField label="Tan narxi jami (so‘m)">
            <span className="control is-disabled">
              <input
                className="mono"
                type="text"
                value={effectiveCostPrice ? effectiveCostPrice.toLocaleString("en-US") : ""}
                readOnly
                disabled
              />
            </span>
          </RfField>
        </div>
      )}

      <div className="rfm-grid-2">
        <RfField label="Miqdori" required error={showErr(missing.stock)}>
          {num(stock, setStock, undefined, { invalid: missing.stock })}
        </RfField>
        <RfField label="O‘lchov birligi">
          <RfSelect value={unit} onChange={(next) => setUnit(next as UnitOption)}>
            <option value="dona">Dona</option>
            <option value="litr">Litr</option>
            <option value="kg">Kg</option>
            <option value="metr">Metr</option>
          </RfSelect>
        </RfField>
      </div>

      <RfField label="Kategoriya" group>
        <div className="rfm-inline">
          <RfSelect value={categoryId} onChange={setCategoryId} ariaLabel="Kategoriya">
            <option value="">Tanlang</option>
            {categoryList.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </RfSelect>
          <button
            type="button"
            className="btn btn-outline btn-icon"
            onClick={() => setNewCategoryModalOpen(true)}
            aria-label="Yangi kategoriya"
            title="Yangi kategoriya"
          >
            <Plus className="ic" size={18} />
          </button>
        </div>
      </RfField>

      {isEdit && (
        <RfField label="Tovar beruvchi">
          <span className="control is-disabled">
            <input value={supplierLabel ?? ""} readOnly disabled />
          </span>
        </RfField>
      )}

      {!isEdit && (
        <>
          <RfField label="Tovar beruvchi" group>
            <div className="rfm-inline">
              <RfSelect value={supplierId} onChange={setSupplierId} ariaLabel="Tovar beruvchi">
                <option value="">Tanlanmagan</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </RfSelect>
              <button
                type="button"
                className="btn btn-outline btn-icon"
                onClick={() => setNewSupplierModalOpen(true)}
                aria-label="Yangi tovar beruvchi"
                title="Yangi tovar beruvchi"
              >
                <Plus className="ic" size={18} />
              </button>
            </div>
          </RfField>
          {supplierId && !(Number(stock) > 0) && (
            <div className="alert alert-warning rfm-alert" role="status">
              <p>{NO_STOCK_SUPPLIER_WARNING}</p>
            </div>
          )}
          {supplierId && (
            <RfField label="To‘lov usuli" group>
              <RfSegment
                value={paymentMethod}
                onChange={setPaymentMethod}
                ariaLabel="To‘lov usuli"
                options={[
                  ["CASH", "Naqd"],
                  ["CARD", "Karta"],
                  ["CREDIT", "Nasiya"],
                ]}
              />
            </RfField>
          )}
          {supplierId && paymentMethod !== "CREDIT" && (
            <RfTillSource outsideTill={outsideTill} onChange={setOutsideTill} />
          )}
        </>
      )}
      <RfField label="Kam qoldi chegarasi" help="Qoldiq shu songa tushganda “Kam qolgan” deb belgilanadi.">
        {num(lowStockAt, setLowStockAt)}
      </RfField>

      {error && (
        <div className="alert alert-danger rfm-alert" role="alert">
          <p>{error}</p>
        </div>
      )}
    </RfDrawer>
  );

  return (
    <>
      {detailsStep}

      <RfModal
        open={newCategoryModalOpen}
        onClose={() => setNewCategoryModalOpen(false)}
        nested
        busy={savingCategory}
        onSubmit={addCategory}
        title="Yangi kategoriya"
        icon={<Tag className="ic" size={20} />}
        width={440}
        footer={
          <>
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => setNewCategoryModalOpen(false)}
              disabled={savingCategory}
            >
              Bekor qilish
            </button>
            <button
              type="submit"
              className={`btn btn-primary${savingCategory ? " is-loading" : ""}`}
              disabled={savingCategory || !newCategoryName.trim()}
            >
              Qo‘shish
            </button>
          </>
        }
      >
        <RfField label="Kategoriya nomi" required error={categoryError || undefined}>
          <span className={`control${categoryError ? " is-error" : ""}`}>
            <input
              autoFocus
              value={newCategoryName}
              onChange={(event) => setNewCategoryName(event.target.value)}
              placeholder="Masalan: Telefonlar"
            />
          </span>
        </RfField>
      </RfModal>

      <RfModal
        open={newSupplierModalOpen}
        onClose={() => setNewSupplierModalOpen(false)}
        nested
        busy={savingSupplier}
        onSubmit={addSupplier}
        title="Yangi tovar beruvchi"
        icon={<Truck className="ic" size={20} />}
        width={440}
        footer={
          <>
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => setNewSupplierModalOpen(false)}
              disabled={savingSupplier}
            >
              Bekor qilish
            </button>
            <button
              type="submit"
              className={`btn btn-primary${savingSupplier ? " is-loading" : ""}`}
              disabled={savingSupplier || !newSupplierName.trim()}
            >
              Qo‘shish
            </button>
          </>
        }
      >
        <RfField label="Nomi" required>
          <span className="control">
            <input autoFocus value={newSupplierName} onChange={(event) => setNewSupplierName(event.target.value)} />
          </span>
        </RfField>
        <RfField label="Telefon" optional error={supplierError || undefined}>
          <span className="control">
            <input
              type="tel"
              value={newSupplierPhone}
              onChange={(event) => setNewSupplierPhone(event.target.value)}
              placeholder="+998"
            />
          </span>
        </RfField>
      </RfModal>

      <LegacyScope>
        <BarcodeScannerModal open={scannerOpen} onClose={() => setScannerOpen(false)} onDetected={handleScanned} />
        <CameraCaptureModal
          open={cameraOpen}
          onClose={() => setCameraOpen(false)}
          onCapture={(dataUrl) => setImages((prev) => [...prev, dataUrl])}
        />
      </LegacyScope>
    </>
  );
}
