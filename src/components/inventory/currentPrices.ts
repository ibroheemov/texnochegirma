import { formatSom } from "@/lib/format";
import { effectivePrice } from "@/lib/productPrice";

export type PricedProduct = {
  price: number;
  costPrice: number;
  onSale: boolean;
  salePrice: number | null;
  usdRate: number | null;
  priceUsd: number | null;
  salePriceUsd: number | null;
};

/** A product's current cost and selling price, with the dollar figure for dollar-priced products. */
export function currentPrices(product: PricedProduct) {
  const withUsd = (som: number, usd?: number | null) => {
    if (!product.usdRate) return formatSom(som);
    const amount = usd ?? som / product.usdRate;
    return `${formatSom(som)} ($${amount.toLocaleString("en-US", { maximumFractionDigits: 2 })})`;
  };
  const selling = effectivePrice(product);
  const discounted = selling !== product.price;
  return [
    { label: "Joriy tan narxi", value: withUsd(product.costPrice) },
    {
      label: discounted ? "Joriy sotish narxi (chegirmada)" : "Joriy sotish narxi",
      value: withUsd(selling, discounted ? product.salePriceUsd : product.priceUsd),
    },
  ];
}
