import { LoginPhoneCard } from "@/components/refine/LoginPhoneCard";
import { RefineEmbed } from "@/components/refine/RefineEmbed";
import { SubscriptionCard, type SubscriptionView } from "@/components/refine/SubscriptionCard";
import "@/components/refine/sozlamalar.css";

/** The administrator's own account: the store's subscription and the phone used to sign in at /login. */
export function AccountCards({
  subscription,
  loginPhone,
  storeSlug,
}: {
  subscription: SubscriptionView;
  loginPhone: string | null;
  storeSlug: string;
}) {
  return (
    <RefineEmbed>
      <SubscriptionCard view={subscription} />
      <LoginPhoneCard initialPhone={loginPhone} storeSlug={storeSlug} />
    </RefineEmbed>
  );
}
