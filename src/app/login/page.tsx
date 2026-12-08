import { cookies } from "next/headers";
import { LoginForm } from "@/components/auth/LoginForm";
import { findStoreBySlug } from "@/lib/storefront";
import { LAST_STORE_COOKIE } from "@/lib/storeLogin";
import { prisma } from "@/lib/prisma";

// Store administrators sign in here by phone. Staff (and anyone with a login) use the "Login" tab, which signs in to
// the store they last used, or else this deployment's own store (LEGACY_STOREFRONT_SLUG, or the oldest active store).
export default async function LoginPage() {
  const lastSlug = (await cookies()).get(LAST_STORE_COOKIE)?.value;
  const staffStore =
    (lastSlug ? await findStoreBySlug(lastSlug) : null) ??
    (process.env.LEGACY_STOREFRONT_SLUG ? await findStoreBySlug(process.env.LEGACY_STOREFRONT_SLUG) : null) ??
    (await firstStore());
  return <LoginForm mode="phone" staffStore={staffStore ? { slug: staffStore.slug, name: staffStore.name } : null} />;
}

async function firstStore() {
  return prisma.store.findFirst({ where: { suspendedAt: null }, orderBy: { createdAt: "asc" } });
}
