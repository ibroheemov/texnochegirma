import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { resolveFeatures, sanitizeFeatures } from "@/lib/features";

export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });

  const store = await prisma.store.findUnique({ where: { id: session.storeId } });
  return NextResponse.json({ store });
}

const STRING_FIELDS = [
  "name",
  "currency",
  "phone",
  "address",
  "logoUrl",
  "receiptFooter",
  "telegramUsername",
  "instagramUsername",
  "telegramBotUsername",
  "telegramChannelUsername",
  "telegramBotToken",
  "telegramChatId",
  "telegramSupportUsername",
  "fxChannelUsername",
  "fxKeyword",
] as const;

const BOOL_FIELDS = [
  "showDebtInUsdOnly",
  "enableMixedPayment",
  "notifyNewOrders",
  "soundAlert",
  "deliveryReminders",
  "autoPrintReceipt",
] as const;

export async function PATCH(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });

  const body = await req.json();
  const data: Record<string, unknown> = {};

  for (const key of STRING_FIELDS) {
    if (body[key] !== undefined) data[key] = body[key] || null;
  }
  for (const key of BOOL_FIELDS) {
    if (body[key] !== undefined) data[key] = Boolean(body[key]);
  }
  if (body.deliveryReminderMinutes !== undefined) {
    const minutes = Math.round(Number(body.deliveryReminderMinutes));
    if (Number.isFinite(minutes)) data.deliveryReminderMinutes = Math.min(1440, Math.max(20, minutes));
  }
  if (body.usdRate !== undefined) {
    data.usdRate = body.usdRate === null || body.usdRate === "" ? null : Number(body.usdRate);
  }
  if (body.fxNumberIndex !== undefined) {
    data.fxNumberIndex = body.fxNumberIndex === null || body.fxNumberIndex === "" ? null : Number(body.fxNumberIndex);
  }
  if (body.locationLat !== undefined) {
    data.locationLat = body.locationLat === null || body.locationLat === "" ? null : Number(body.locationLat);
  }
  if (body.locationLng !== undefined) {
    data.locationLng = body.locationLng === null || body.locationLng === "" ? null : Number(body.locationLng);
  }
  if (body.customPaymentMethods !== undefined) {
    data.customPaymentMethods = body.customPaymentMethods;
  }
  if (body.deferredPaymentMethods !== undefined) {
    data.deferredPaymentMethods = body.deferredPaymentMethods;
  }
  if (body.features !== undefined) {
    if (session.role !== "ADMIN") {
      return NextResponse.json({ error: "Funksiyalarni faqat administrator o'zgartira oladi" }, { status: 403 });
    }
    const current = await prisma.store.findUnique({ where: { id: session.storeId }, select: { features: true } });
    data.features = { ...resolveFeatures(current?.features), ...sanitizeFeatures(body.features) };
  }
  if (body.paymentMethodOrder !== undefined) {
    if (!Array.isArray(body.paymentMethodOrder) || body.paymentMethodOrder.some((item: unknown) => typeof item !== "string")) {
      return NextResponse.json({ error: "To'lov usullari tartibi noto'g'ri" }, { status: 400 });
    }
    data.paymentMethodOrder = body.paymentMethodOrder;
  }
  if (data.name === null || data.name === "") {
    return NextResponse.json({ error: "Do'kon nomini kiriting" }, { status: 400 });
  }

  const store = await prisma.store.update({
    where: { id: session.storeId },
    data,
  });

  return NextResponse.json({ store });
}
