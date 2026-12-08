"use client";

import { useState } from "react";
import type { Product } from "@prisma/client";
import { Wallet, ArrowDownLeft, ArrowUpRight, Landmark, FileBarChart, Truck, Users, Clock, PackagePlus } from "lucide-react";
import { SectionTabs } from "@/components/ui/SectionTabs";
import { FinanceView } from "./FinanceView";
import { KirimTab } from "./KirimTab";
import { ChiqimTab } from "./ChiqimTab";
import { HisobotTab } from "./HisobotTab";
import { TovarBeruvchiTab } from "./TovarBeruvchiTab";
import { SotuvchilarTab } from "./SotuvchilarTab";
import { SettlementsTab } from "./SettlementsTab";
import { XaqdorlarTab } from "./XaqdorlarTab";
import { CreditView } from "@/components/credit/CreditView";

type Tab =
  | "kassa"
  | "kirim"
  | "chiqim"
  | "nasiya"
  | "hisobot"
  | "tovar"
  | "sotuvchilar"
  | "settlements"
  | "xaqdorlar";

const TABS: { key: Tab; label: string; icon: typeof Wallet }[] = [
  { key: "kassa", label: "Kassa", icon: Wallet },
  { key: "kirim", label: "Kirim", icon: ArrowDownLeft },
  { key: "chiqim", label: "Chiqim", icon: ArrowUpRight },
  { key: "nasiya", label: "Nasiya", icon: Landmark },
  { key: "xaqdorlar", label: "Xaqdorlar", icon: PackagePlus },
  { key: "hisobot", label: "Hisobot", icon: FileBarChart },
  { key: "tovar", label: "Tovar beruvchi", icon: Truck },
  { key: "sotuvchilar", label: "Sotuvchilar", icon: Users },
  { key: "settlements", label: "Ishonch/Yuksalish", icon: Clock },
];

export type CustomerOption = { id: string; name: string; phone: string | null };

export function MoliyaTabs({
  products,
  customers,
  usdRate,
  showDebtInUsdOnly,
}: {
  products: Product[];
  customers: CustomerOption[];
  usdRate?: number | null;
  showDebtInUsdOnly?: boolean;
}) {
  const [tab, setTab] = useState<Tab>("kassa");

  return (
    <div className="flex flex-col gap-4">
      <SectionTabs tabs={TABS} value={tab} onChange={setTab} label="Moliya bo'limlari" />

      {tab === "kassa" && <FinanceView />}
      {tab === "kirim" && <KirimTab />}
      {tab === "chiqim" && <ChiqimTab />}
      {tab === "nasiya" && <CreditView />}
      {tab === "xaqdorlar" && <XaqdorlarTab customers={customers} products={products} />}
      {tab === "hisobot" && <HisobotTab />}
      {tab === "tovar" && (
        <TovarBeruvchiTab products={products} usdRate={usdRate} showDebtInUsdOnly={showDebtInUsdOnly} />
      )}
      {tab === "sotuvchilar" && <SotuvchilarTab />}
      {tab === "settlements" && <SettlementsTab />}
    </div>
  );
}
