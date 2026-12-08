import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { isPhoneUserAgent } from "@/lib/device";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { AdminShell } from "@/components/layout/AdminShell";
import { BillingBanner } from "@/components/billing/BillingBanner";
import { storeBilling } from "@/lib/billing";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession();
  if (!session) redirect("/login");

  const isEmployee = session.role === "EMPLOYEE";
  const [store, user] = await Promise.all([
    prisma.store.findUnique({ where: { id: session.storeId } }),
    isEmployee
      ? prisma.employee.findFirst({ where: { id: session.employeeId, active: true }, select: { name: true } })
      : prisma.user.findUnique({ where: { id: session.userId } }),
  ]);

  if (!store || !user) redirect("/login");

  // Also issues the next invoice when it is due, so billing needs no scheduler. Covers New design pages too: for them
  // AdminShell renders its children (this banner and the New design layout) as they are.
  const billing = await storeBilling(store.id);
  const amountDue = billing.unpaid.reduce((sum, invoice) => sum + invoice.amount, 0);
  const phoneGuess = isPhoneUserAgent((await headers()).get("user-agent"));

  return (
    <AdminShell storeName={store.name} userName={user.name} restricted={isEmployee} phoneGuess={phoneGuess}>
      <BillingBanner status={billing} amountDue={amountDue} isAdmin={session.role === "ADMIN"} />
      {children}
    </AdminShell>
  );
}
