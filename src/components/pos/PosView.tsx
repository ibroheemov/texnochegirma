"use client";

import { ImageLightbox } from "@/components/ui/ImageLightbox";
import { productImages } from "@/lib/productImages";
import { useIsPhone } from "@/lib/useIsPhone";
import { BarcodeScannerModal } from "./BarcodeScannerModal";
import { ReceiptModal } from "./ReceiptModal";
import { MixedPaymentModal } from "./MixedPaymentModal";
import { PosDesktop } from "./PosDesktop";
import { PosMobile } from "./PosMobile";
import { DraftsSheet, PostponeSheet } from "./SaleDraftSheets";
import { usePosSale, type PosViewProps } from "./usePosSale";

export type { CartLine, PaymentMethod, PriceAdjustment, ProductWithCategory } from "./usePosSale";

/**
 * The Kassa sale screen. One hook holds the sale; phones get a dedicated touch layout, wider screens the
 * product grid with the cart column. The scanner, receipt, mixed payment, photo and postpone dialogs are shared.
 */
export function PosView({
  phoneGuess,
  hasBottomNav = true,
  ...props
}: PosViewProps & {
  /** Server's guess from the user agent, so phones render the phone layout from the first paint. */
  phoneGuess?: boolean;
  hasBottomNav?: boolean;
}) {
  const s = usePosSale(props);
  const isPhone = useIsPhone(phoneGuess);
  const lightboxImages = s.lightboxProduct ? productImages(s.lightboxProduct) : [];

  return (
    <>
      {isPhone ? (
        <PosMobile s={s} categories={props.categories} hasBottomNav={hasBottomNav} />
      ) : (
        <PosDesktop s={s} categories={props.categories} />
      )}

      <BarcodeScannerModal
        open={s.scannerOpen}
        onClose={() => s.setScannerOpen(false)}
        onDetected={(code) => void s.handleScanned(code)}
      />

      {s.receipt && (
        <ReceiptModal
          open={s.receiptPreviewOpen}
          onClose={() => s.setReceiptPreviewOpen(false)}
          sale={s.lastSale}
          settings={s.receipt}
        />
      )}

      <MixedPaymentModal
        open={s.mixedModalOpen}
        onClose={() => s.setMixedModalOpen(false)}
        total={s.total}
        cash={s.mixedCash}
        card={s.mixedCard}
        credit={s.mixedCredit}
        customMethods={s.customPaymentMethods}
        customAmounts={s.mixedCustomAmounts}
        onChangeCash={s.setMixedCash}
        onChangeCard={s.setMixedCard}
        onChangeCredit={s.setMixedCredit}
        onChangeCustom={(name, v) => s.setMixedCustomAmounts((prev) => ({ ...prev, [name]: v }))}
        onConfirm={() => s.setMixedModalOpen(false)}
      />

      <PostponeSheet s={s} />
      <DraftsSheet s={s} />

      {s.lightboxProduct && lightboxImages.length > 0 && (
        <ImageLightbox
          title={s.lightboxProduct.name}
          images={lightboxImages}
          index={s.lightboxIndex}
          onIndexChange={s.setLightboxIndex}
          onClose={() => s.setLightboxProduct(null)}
        />
      )}
    </>
  );
}
