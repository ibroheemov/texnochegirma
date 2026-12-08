"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronRight, LayoutGrid, LogOut, Moon, Sun, ExternalLink } from "lucide-react";
import { cn } from "@/lib/cn";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { bottomNavItems, isNavActive, moreNavItems, storeNavItem } from "./nav-items";
import { useTheme } from "./ThemeToggle";

/** Phone-only bottom tab bar: the four daily sections plus "Ko'proq". */
export function BottomNav({ onMore, moreOpen }: { onMore: () => void; moreOpen: boolean }) {
  const pathname = usePathname();
  const onPrimary = bottomNavItems.some((item) => isNavActive(item.href, pathname));

  return (
    <nav
      aria-label="Asosiy bo'limlar"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-surface/95 pb-[var(--safe-bottom)] backdrop-blur md:hidden"
    >
      <div className="mx-auto grid h-[var(--bottom-nav-h)] max-w-lg grid-cols-5">
        {bottomNavItems.map((item) => {
          const active = !moreOpen && isNavActive(item.href, pathname);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className="tap flex flex-col items-center justify-center gap-1"
            >
              <NavIcon active={active}>
                <item.icon size={20} strokeWidth={active ? 2.4 : 2} />
              </NavIcon>
              <span className={cn("text-[11px] font-medium leading-none", active ? "text-accent" : "text-muted")}>
                {item.label}
              </span>
            </Link>
          );
        })}
        <button
          type="button"
          onClick={onMore}
          aria-haspopup="dialog"
          aria-expanded={moreOpen}
          className="tap flex flex-col items-center justify-center gap-1"
        >
          <NavIcon active={moreOpen || !onPrimary}>
            <LayoutGrid size={20} strokeWidth={moreOpen || !onPrimary ? 2.4 : 2} />
          </NavIcon>
          <span
            className={cn(
              "text-[11px] font-medium leading-none",
              moreOpen || !onPrimary ? "text-accent" : "text-muted"
            )}
          >
            Ko&apos;proq
          </span>
        </button>
      </div>
    </nav>
  );
}

function NavIcon({ active, children }: { active: boolean; children: React.ReactNode }) {
  return (
    <span
      className={cn(
        "flex h-8 w-14 items-center justify-center rounded-full transition-colors",
        active ? "bg-accent-soft text-accent" : "text-muted"
      )}
    >
      {children}
    </span>
  );
}

/**
 * Phone "Ko'proq" sheet: the account, the sections that are not in the bottom bar, the storefront link,
 * the theme switch and logout. Employees (Kassa only) get just the account rows.
 */
export function MoreSheet({
  open,
  onClose,
  storeName,
  userName,
  restricted,
  onLogout,
}: {
  open: boolean;
  onClose: () => void;
  storeName: string;
  userName: string;
  restricted: boolean;
  onLogout: () => void;
}) {
  const pathname = usePathname();
  const { theme, toggle } = useTheme();

  return (
    <BottomSheet open={open} onClose={onClose} title="Menyu" bodyClassName="flex flex-col gap-4">
      <div className="flex items-center gap-3 rounded-2xl bg-surface-muted p-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-accent text-base font-bold text-accent-foreground">
          {userName.slice(0, 1).toUpperCase()}
        </span>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold">{userName}</p>
          <p className="truncate text-xs text-muted">{storeName}</p>
        </div>
      </div>

      {!restricted && (
        <MenuGroup>
          {moreNavItems.map((item) => {
            const active = isNavActive(item.href, pathname);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={onClose}
                aria-current={active ? "page" : undefined}
                className={cn(rowClass, active && "text-accent")}
              >
                <RowIcon active={active}>
                  <item.icon size={18} />
                </RowIcon>
                <span className="flex-1">{item.label}</span>
                <ChevronRight size={18} className="text-muted" />
              </Link>
            );
          })}
          <a href={storeNavItem.href} target="_blank" rel="noreferrer" onClick={onClose} className={rowClass}>
            <RowIcon>
              <storeNavItem.icon size={18} />
            </RowIcon>
            <span className="flex-1">{storeNavItem.label}</span>
            <ExternalLink size={16} className="text-muted" />
          </a>
        </MenuGroup>
      )}

      <MenuGroup>
        <button type="button" role="switch" aria-checked={theme === "dark"} onClick={toggle} className={rowClass}>
          <RowIcon>{theme === "dark" ? <Moon size={18} /> : <Sun size={18} />}</RowIcon>
          <span className="flex-1 text-left">Tungi rejim</span>
          <span
            aria-hidden="true"
            className={cn(
              "relative block h-7 w-12 shrink-0 rounded-full transition-colors",
              theme === "dark" ? "bg-accent" : "bg-border"
            )}
          >
            <span
              className={cn(
                "absolute left-0 top-0.5 h-6 w-6 rounded-full bg-white shadow transition-transform",
                theme === "dark" ? "translate-x-[22px]" : "translate-x-0.5"
              )}
            />
          </span>
        </button>
        <button type="button" onClick={onLogout} className={cn(rowClass, "text-danger")}>
          <RowIcon danger>
            <LogOut size={18} />
          </RowIcon>
          <span className="flex-1 text-left">Chiqish</span>
        </button>
      </MenuGroup>
    </BottomSheet>
  );
}

const rowClass =
  "tap flex min-h-[52px] w-full items-center gap-3 px-3 text-[15px] font-medium transition-colors active:bg-surface-muted";

function MenuGroup({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-col divide-y divide-border overflow-hidden rounded-2xl border border-border">
      {children}
    </div>
  );
}

function RowIcon({ active, danger, children }: { active?: boolean; danger?: boolean; children: React.ReactNode }) {
  return (
    <span
      className={cn(
        "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl",
        danger ? "bg-danger-soft text-danger" : active ? "bg-accent-soft text-accent" : "bg-surface-muted text-foreground"
      )}
    >
      {children}
    </span>
  );
}
