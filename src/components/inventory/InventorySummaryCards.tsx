import { Card } from "@/components/ui/Card";
import { formatSom, formatUsd } from "@/lib/format";
import type { UsdRateInfo } from "@/lib/usdRate";
import { Wallet, TrendingUp } from "lucide-react";

export function InventorySummaryCards({
  totalCostValue,
  totalSaleValue,
  usdRateInfo,
}: {
  totalCostValue: number;
  totalSaleValue: number;
  usdRateInfo?: UsdRateInfo | null;
}) {
  const usdSub = usdRateInfo
    ? usdRateInfo.source === "cbu"
      ? ` · CBU kursi: 1$=${usdRateInfo.rate.toLocaleString("en-US")} so'm (${usdRateInfo.date})`
      : usdRateInfo.source === "telegram"
        ? ` · Bozor kursi: 1$=${usdRateInfo.rate.toLocaleString("en-US")} so'm`
        : " · qo'lda kiritilgan kurs"
    : "";

  const items = [
    {
      label: "Jami tan narx",
      value: formatSom(totalCostValue),
      valueSuffix: usdRateInfo ? ` (${formatUsd(totalCostValue, usdRateInfo.rate)})` : "",
      sub: `Barcha mahsulotlar bo'yicha${usdSub}`,
      icon: Wallet,
    },
    {
      label: "Sotuv qiymati",
      value: formatSom(totalSaleValue),
      valueSuffix: "",
      sub: "Qoldiq × sotuv narxi; tushum emas",
      icon: TrendingUp,
    },
  ];

  const rateNote = usdRateInfo
    ? `1$ = ${usdRateInfo.rate.toLocaleString("en-US")} so'm${
        usdRateInfo.source === "cbu" ? " (CBU)" : usdRateInfo.source === "telegram" ? " (bozor)" : " (qo'lda)"
      }`
    : null;

  return (
    <>
    {/* Phones: one compact two-column strip. */}
    <div className="stat-tile rounded-2xl px-4 py-3 shadow-sm md:hidden">
      <div className="flex flex-col divide-y divide-white/25">
        {items.map((item) => (
          <div key={item.label} className="flex items-center justify-between gap-3 py-2 first:pt-0">
            <span className="flex shrink-0 items-center gap-1.5 text-[13px] font-medium text-white/85">
              <item.icon size={14} /> {item.label}
            </span>
            <span className="min-w-0 text-right">
              <span className="block truncate text-base font-bold tabular-nums text-white">{item.value}</span>
              {item.valueSuffix && (
                <span className="block text-xs font-semibold text-white/85">
                  {item.valueSuffix.trim().replace(/[()]/g, "")}
                </span>
              )}
            </span>
          </div>
        ))}
      </div>
      <p className="border-t border-white/25 pt-2 text-[11px] text-white/80">
        Sotuv qiymati: qoldiq × sotuv narxi, tushum emas{rateNote && ` · ${rateNote}`}
      </p>
    </div>
    <div className="hidden grid-cols-1 gap-4 sm:grid-cols-2 md:grid">
      {items.map((item) => (
        <Card key={item.label} className="stat-tile p-4">
          <div className="flex items-start justify-between">
            <span className="text-sm font-semibold text-white/85">{item.label}</span>
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white/20 text-white">
              <item.icon size={16} />
            </span>
          </div>
          <div className="mt-2 text-xl font-bold leading-tight text-white">
            {item.value}
            {item.valueSuffix && <span className="text-sm font-semibold text-white/85">{item.valueSuffix}</span>}
          </div>
          <p className="mt-1 text-xs text-white/85">{item.sub}</p>
        </Card>
      ))}
    </div>
    </>
  );
}
