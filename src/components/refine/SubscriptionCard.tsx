import { CreditCard } from "lucide-react";
import { formatSom } from "@/lib/format";
import { PayInvoiceButton } from "./PayInvoiceButton";

const dateFmt = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Tashkent", day: "2-digit", month: "2-digit", year: "numeric" });

export type SubscriptionView = {
  state: "free" | "active" | "grace" | "readOnly";
  paidUntil: Date | null;
  readOnlyFrom: Date | null;
  branches: number;
  monthly: number;
  monthlyPrice: number;
  extraBranchPrice: number;
  unpaid: { id: string; periodStart: Date; periodEnd: Date; amount: number; branches: number }[];
  /** At least one card is in the pool, so the oldest invoice can be paid here. */
  canPay: boolean;
};

const STATE_TEXT = {
  free: "Bepul",
  active: "Faol",
  grace: "Muddati o‘tgan",
  readOnly: "Faqat ko‘rish rejimi",
} as const;

/** Sozlamalar: the store's subscription, its price and open invoices. */
export function SubscriptionCard({ view }: { view: SubscriptionView }) {
  return (
    <div className="card sz-card">
      <div className="sz-head">
        <span className="ic-tile">
          <CreditCard className="ic" size={20} />
        </span>
        <div className="sz-head-text">
          <h3>Obuna · {STATE_TEXT[view.state]}</h3>
          <p>
            {view.state === "free"
              ? "Bu do‘kon uchun to‘lov olinmaydi."
              : view.state === "active"
                ? `${dateFmt.format(view.paidUntil!)} gacha to‘langan.`
                : view.state === "grace"
                  ? `${dateFmt.format(view.paidUntil!)} da tugagan. ${dateFmt.format(view.readOnlyFrom!)} dan faqat ko‘rish rejimi yoqiladi.`
                  : "Muddat tugagan: to‘lov qilinmaguncha sotuv va o‘zgartirishlar to‘xtatilgan."}
          </p>
        </div>
      </div>

      {view.state !== "free" && (
        <section className="sz-group">
          <h4 className="t-overline">Narx</h4>
          <p className="t-body-sm">
            {formatSom(view.monthlyPrice)} / oy (1 filial)
            {view.branches > 1 && ` + ${view.branches - 1} qo‘shimcha filial × ${formatSom(view.extraBranchPrice)}`} ={" "}
            <b>{formatSom(view.monthly)} / oy</b>
          </p>
        </section>
      )}

      {view.state === "active" && view.unpaid.length === 0 && view.canPay && (
        <section className="sz-group">
          <h4 className="t-overline">Oldindan to‘lash</h4>
          <p className="t-body-sm">
            Keyingi oy uchun {formatSom(view.monthly)} hozir to‘lanishi mumkin: obuna {dateFmt.format(view.paidUntil!)} dan keyin yana bir
            oyga uzayadi, qolgan kunlar yo‘qolmaydi.
          </p>
          <PayInvoiceButton label="Oldindan to‘lash" />
        </section>
      )}

      {view.unpaid.length > 0 && (
        <section className="sz-group">
          <h4 className="t-overline">To‘lanishi kerak</h4>
          <ul className="sz-list">
            {view.unpaid.map((invoice) => (
              <li key={invoice.id}>
                <div className="sz-row" style={{ cursor: "default" }}>
                  <span className="sz-text">
                    <b>{formatSom(invoice.amount)}</b>
                    <span>
                      {dateFmt.format(invoice.periodStart)} – {dateFmt.format(invoice.periodEnd)} · {invoice.branches} filial
                    </span>
                  </span>
                </div>
              </li>
            ))}
          </ul>
          {view.canPay ? (
            <PayInvoiceButton invoiceId={view.unpaid[0].id} />
          ) : (
            <p className="t-body-sm">To‘lov uchun Savdo bilan bog‘laning.</p>
          )}
        </section>
      )}
    </div>
  );
}
