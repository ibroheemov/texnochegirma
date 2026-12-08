import { checkInPlace } from "@/lib/branchLocation";
import { productImageOmit, withImageUrls } from "@/lib/productImageUrls";
import { getScope } from "@/lib/scope";
import { inStockWhere, withBranchStock } from "@/lib/stock";
import { prisma } from "@/lib/prisma";
import { getDaySummary, startOfDay } from "@/lib/stats";
import { syncUsdPrices } from "@/lib/usdRate";
import { KassaStats } from "@/components/pos/KassaStats";
import { PosView } from "@/components/pos/PosView";
import { MyAttendanceCard } from "@/components/employees/MyAttendanceCard";
import { PendingOrders } from "@/components/orders/PendingOrders";

export default async function KassaPage() {
  const scope = await getScope();
  if (!scope) return null;
  const { session } = scope;

  await syncUsdPrices(session.storeId);

  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);

  const isEmployee = session.role === "EMPLOYEE";
  const [summary, prevSummary, products, categories, customers, store, employees, currentUser] = await Promise.all([
    getDaySummary(session.storeId, today, scope.branchId),
    getDaySummary(session.storeId, yesterday, scope.branchId),
    // Employees sell here: products in stock in their branch, with the branch's counts.
    prisma.product.findMany({
      where: { storeId: session.storeId, ...inStockWhere(scope.branchId) },
      orderBy: { name: "asc" },
      take: 24,
      include: { category: true },
      omit: productImageOmit,
    })
      .then((rows) => withBranchStock(rows, scope.branchId))
      .then(withImageUrls),
    prisma.category.findMany({ where: { storeId: session.storeId }, orderBy: { name: "asc" } }),
    prisma.customer.findMany({ where: { storeId: session.storeId }, orderBy: { name: "asc" } }),
    prisma.store.findUnique({ where: { id: session.storeId } }),
    isEmployee
      ? Promise.resolve([] as { id: string; name: string }[])
      : prisma.employee.findMany({
          where: {
            storeId: session.storeId,
            active: true,
            ...(scope.branchId ? { OR: [{ branchId: scope.branchId }, { branchId: null }] } : {}),
          },
          orderBy: { name: "asc" },
          select: { id: true, name: true },
        }),
    isEmployee
      ? prisma.employee.findUnique({ where: { id: session.employeeId }, select: { name: true } })
      : prisma.user.findUnique({ where: { id: session.userId }, select: { name: true } }),
  ]);

  const me = isEmployee
    ? await prisma.employee.findUnique({
        where: { id: session.employeeId },
        include: { branch: { select: { lat: true, lng: true, radius: true } } },
      })
    : null;
  const todayAttendance = me
    ? await prisma.attendance.findFirst({
        where: { employeeId: me.id, date: { gte: startOfDay(today), lt: new Date(startOfDay(today).getTime() + 86400000) } },
      })
    : null;

  const receiptSettings = {
    storeName: store?.name ?? "",
    phone: store?.phone ?? null,
    address: store?.address ?? null,
    logoUrl: store?.logoUrl || "/logo.png",
    telegramUsername: store?.telegramUsername ?? null,
    instagramUsername: store?.instagramUsername ?? null,
    telegramBotUsername: store?.telegramBotUsername ?? null,
    telegramChannelUsername: store?.telegramChannelUsername ?? null,
    footer: store?.receiptFooter ?? null,
    autoPrint: store?.autoPrintReceipt ?? false,
  };

  return (
    <div className="flex flex-col gap-4 md:gap-6">
      {me && (
        <MyAttendanceCard
          employeeId={me.id}
          employeeName={me.name}
          requireLocation={checkInPlace(me, me.branch) != null}
          requireFace={!!me.faceDescriptor}
          checkIn={todayAttendance?.checkIn?.toISOString() ?? null}
          checkOut={todayAttendance?.checkOut?.toISOString() ?? null}
        />
      )}

      {!isEmployee && (
        <KassaStats
          initialSummary={summary}
          prevSummary={{ totalSales: prevSummary.totalSales, totalProfit: prevSummary.totalProfit }}
          receipt={receiptSettings}
        />
      )}

      {!isEmployee && store?.notifyNewOrders !== false && <PendingOrders soundAlert={store?.soundAlert ?? true} />}

      <PosView
        initialProducts={products}
        categories={categories}
        customers={customers}
        employees={employees}
        currentUserName={currentUser?.name ?? "Men"}
        enableMixedPayment={store?.enableMixedPayment ?? true}
        customPaymentMethods={Array.isArray(store?.customPaymentMethods) ? (store.customPaymentMethods as string[]) : []}
        deferredPaymentMethods={
          store?.deferredPaymentMethods && typeof store.deferredPaymentMethods === "object"
            ? (store.deferredPaymentMethods as Record<string, boolean>)
            : {}
        }
        receipt={receiptSettings}
        hasBottomNav={!isEmployee}
      />
    </div>
  );
}
