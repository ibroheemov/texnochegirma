import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { monthlyAmount, storeBilling } from "@/lib/billing";
import { AccountCards } from "@/components/settings/AccountCards";
import {
  StoreInfoForm,
  StorefrontLinkCard,
  PaymentSettingsCard,
  UsdRateCard,
  NotificationsCard,
  ReceiptSettingsCard,
  TelegramBotCard,
  DataExportCard,
  PasswordForm,
  WipeStoreCard,
} from "@/components/settings/SettingsForms";

export default async function SozlamalarPage() {
  const session = await getSession();
  if (!session) return null;

  const store = await prisma.store.findUnique({ where: { id: session.storeId } });
  if (!store) return null;

  const storeData = {
    ...store,
    customPaymentMethods: Array.isArray(store.customPaymentMethods)
      ? (store.customPaymentMethods as string[])
      : null,
    deferredPaymentMethods:
      store.deferredPaymentMethods && typeof store.deferredPaymentMethods === "object"
        ? (store.deferredPaymentMethods as Record<string, boolean>)
        : null,
  };

  const account =
    session.role === "ADMIN"
      ? await Promise.all([
          prisma.user.findUnique({ where: { id: session.userId }, select: { phone: true } }),
          storeBilling(store.id),
          prisma.branch.count({ where: { storeId: store.id } }),
          prisma.paymentCard.count({ where: { active: true } }),
        ])
      : null;

  return (
    <div className="flex flex-col gap-4 md:gap-6">
      {account && (
        <AccountCards
          loginPhone={account[0]?.phone ?? null}
          storeSlug={store.slug}
          subscription={{
            state: account[1].state,
            paidUntil: account[1].paidUntil,
            readOnlyFrom: account[1].readOnlyFrom,
            branches: account[2],
            monthly: monthlyAmount(account[2], account[1].settings),
            monthlyPrice: account[1].settings.monthlyPrice,
            extraBranchPrice: account[1].settings.extraBranchPrice,
            canPay: account[3] > 0,
            unpaid: account[1].unpaid.map((i) => ({
              id: i.id,
              periodStart: i.periodStart,
              periodEnd: i.periodEnd,
              amount: i.amount,
              branches: i.branches,
            })),
          }}
        />
      )}
      <StorefrontLinkCard slug={store.slug} />
      <PaymentSettingsCard store={storeData} />
      <UsdRateCard store={storeData} />
      <NotificationsCard store={storeData} />
      <ReceiptSettingsCard store={storeData} />
      <TelegramBotCard store={storeData} />
      <StoreInfoForm store={storeData} />
      <DataExportCard />
      <PasswordForm />
      {session.role === "ADMIN" && (
        <WipeStoreCard storeName={store.name} />
      )}
    </div>
  );
}
