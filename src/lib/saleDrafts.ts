import type { Prisma } from "@prisma/client";
import type { PriceAdjustment, ProductWithCategory } from "@/components/pos/usePosSale";

// Kassa "Qoralamalar / Kechiktirilganlar": autosaved drafts and postponed sales (SaleDraft in schema.prisma).

export type SaleDraftKindName = "DRAFT" | "POSTPONED";

export type SaleDraftItem = { productId: string; qty: number; adjustment: PriceAdjustment | null };

export type SaleDraftLine = { product: ProductWithCategory; qty: number; adjustment: PriceAdjustment | null };

export type SaleDraftDto = {
  id: string;
  number: number;
  kind: SaleDraftKindName;
  itemCount: number;
  total: number;
  discountValue: number;
  discountUnit: "percent" | "amount";
  customerId: string | null;
  customerName: string | null;
  employeeId: string | null;
  employeeName: string | null;
  note: string | null;
  /** ISO. Postponed sales are "Faol" until this moment, then "Muddati o'tgan". */
  expiresAt: string | null;
  postponedAt: string | null;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
  lines: SaleDraftLine[];
};

export function formatDraftNumber(number: number) {
  return String(number).padStart(6, "0");
}

export function isDraftExpired(draft: Pick<SaleDraftDto, "kind" | "expiresAt">, now = Date.now()) {
  return draft.kind === "POSTPONED" && !!draft.expiresAt && new Date(draft.expiresAt).getTime() <= now;
}

const MAX_LINES = 200;

function toInt(value: unknown, max = 2_000_000_000) {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? Math.min(max, Math.max(0, Math.round(n))) : 0;
}

function parseAdjustment(raw: unknown): PriceAdjustment | null {
  if (!raw || typeof raw !== "object") return null;
  const { direction, unit, value } = raw as Record<string, unknown>;
  if (direction !== "discount" && direction !== "increase" && direction !== "set") return null;
  if (unit !== "percent" && unit !== "amount") return null;
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0) return null;
  return { direction, unit, value: number };
}

export type DraftFields = {
  items: SaleDraftItem[];
  itemCount: number;
  total: number;
  discountValue: number;
  discountUnit: "percent" | "amount";
  customerId: string | null;
  employeeId: string | null;
};

/** Validates the cart snapshot the Kassa autosaves. Returns an error string or the cleaned fields. */
export function parseDraftFields(raw: unknown): { error: string } | { data: DraftFields } {
  if (!raw || typeof raw !== "object") return { error: "Noto'g'ri so'rov" };
  const body = raw as Record<string, unknown>;
  if (!Array.isArray(body.items) || body.items.length === 0) return { error: "Savat bo'sh" };
  if (body.items.length > MAX_LINES) return { error: "Savat juda katta" };

  const items: SaleDraftItem[] = [];
  for (const entry of body.items) {
    if (!entry || typeof entry !== "object") return { error: "Noto'g'ri tovar" };
    const { productId, qty, adjustment } = entry as Record<string, unknown>;
    const quantity = toInt(qty, 1_000_000);
    if (typeof productId !== "string" || !productId || quantity < 1) return { error: "Noto'g'ri tovar" };
    items.push({ productId, qty: quantity, adjustment: parseAdjustment(adjustment) });
  }

  return {
    data: {
      items,
      itemCount: items.reduce((sum, item) => sum + item.qty, 0),
      total: toInt(body.total),
      discountValue: toInt(body.discountValue),
      discountUnit: body.discountUnit === "amount" ? "amount" : "percent",
      customerId: typeof body.customerId === "string" && body.customerId ? body.customerId : null,
      employeeId: typeof body.employeeId === "string" && body.employeeId ? body.employeeId : null,
    },
  };
}

export const itemsToJson = (items: SaleDraftItem[]) => items as unknown as Prisma.InputJsonValue;
