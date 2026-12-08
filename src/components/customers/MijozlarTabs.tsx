"use client";

import { useState } from "react";
import { Users, Package, Truck } from "lucide-react";
import { SectionTabs } from "@/components/ui/SectionTabs";
import { CustomerTable } from "./CustomerTable";
import { OrdersDataView } from "@/components/orders/OrdersDataView";
import type { CustomerRow } from "@/lib/types";

type Tab = "mijozlar" | "buyurtmalar" | "yetkazish";

const TABS: { key: Tab; label: string; icon: typeof Users }[] = [
  { key: "mijozlar", label: "Mijozlar", icon: Users },
  { key: "buyurtmalar", label: "Buyurtmalar", icon: Package },
  { key: "yetkazish", label: "Yetkazish", icon: Truck },
];

export function MijozlarTabs({ customers, initialTab = "mijozlar" }: { customers: CustomerRow[]; initialTab?: Tab }) {
  const [tab, setTab] = useState<Tab>(initialTab);

  return (
    <div className="flex flex-col gap-4">
      <SectionTabs tabs={TABS} value={tab} onChange={setTab} label="Mijozlar bo'limlari" />

      {tab === "mijozlar" && <CustomerTable initialCustomers={customers} />}
      {tab === "buyurtmalar" && <OrdersDataView variant="orders" />}
      {tab === "yetkazish" && <OrdersDataView variant="delivery" />}
    </div>
  );
}
