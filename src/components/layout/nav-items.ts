import {
  ShoppingCart,
  Package,
  Users,
  Wallet,
  BookOpen,
  UserCog,
  Tags,
  Store,
  Settings,
  type LucideIcon,
} from "lucide-react";

export type NavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
};

export const navItems: NavItem[] = [
  { href: "/admin", label: "Kassa", icon: ShoppingCart },
  { href: "/admin/ombor", label: "Ombor", icon: Package },
  { href: "/admin/mijozlar", label: "Mijozlar", icon: Users },
  { href: "/admin/moliya", label: "Moliya", icon: Wallet },
  { href: "/admin/qarz-daftari", label: "Qarz daftari", icon: BookOpen },
  { href: "/admin/xodimlar", label: "Xodimlar", icon: UserCog },
  { href: "/admin/kategoriyalar", label: "Kategoriyalar", icon: Tags },
  { href: "/admin/sozlamalar", label: "Sozlamalar", icon: Settings },
];

/** Phones: the bottom bar holds the four daily sections; the rest live in the "Ko'proq" sheet. */
const bottomBarHrefs = ["/admin", "/admin/ombor", "/admin/mijozlar", "/admin/moliya"];
export const bottomNavItems = navItems.filter((item) => bottomBarHrefs.includes(item.href));
export const moreNavItems = navItems.filter((item) => !bottomBarHrefs.includes(item.href));

export function isNavActive(href: string, pathname: string) {
  return href === "/admin" ? pathname === "/admin" : pathname.startsWith(href);
}

export const storeNavItem: NavItem = { href: "/do-kon", label: "Do'kon", icon: Store };
