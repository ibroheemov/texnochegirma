"use client";

import { useEffect, useState } from "react";
import { Menu, LogOut, MoreVertical } from "lucide-react";
import { Sidebar } from "./Sidebar";
import { ThemeToggle } from "./ThemeToggle";
import { BottomNav, MoreSheet } from "./MobileNav";
import { cn } from "@/lib/cn";
import { PhoneGuessContext } from "@/lib/useIsPhone";
import { useRouter, usePathname } from "next/navigation";
import { pageTitles } from "@/lib/page-titles";
import { DeliveryBell, DeliveryReminders } from "@/components/orders/DeliveryReminders";

export function AdminShell({
  storeName,
  userName,
  restricted = false,
  phoneGuess = false,
  children,
}: {
  storeName: string;
  userName: string;
  /** Employee accounts only see the Kassa page. */
  restricted?: boolean;
  /** Server's user-agent guess, so phone layouts render from the first paint. */
  phoneGuess?: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const router = useRouter();
  const pathname = usePathname();
  const page = pageTitles[pathname];

  // Navigating (bottom bar, a link in the sheet, browser back) closes the phone menu.
  const [menuPath, setMenuPath] = useState(pathname);
  if (menuPath !== pathname) {
    setMenuPath(pathname);
    setMoreOpen(false);
  }

  // Remember the desktop collapsed state between visits (read after mount to keep SSR markup stable).
  useEffect(() => {
    try {
      setCollapsed(localStorage.getItem("admin-sidebar-collapsed") === "1");
    } catch {
      /* storage unavailable */
    }
  }, []);

  function toggleCollapsed() {
    setCollapsed((value) => {
      const next = !value;
      try {
        localStorage.setItem("admin-sidebar-collapsed", next ? "1" : "0");
      } catch {
        /* storage unavailable */
      }
      return next;
    });
  }

  async function logout() {
    const res = await fetch("/api/auth/logout", { method: "POST" });
    const data = (await res.json().catch(() => ({}))) as { redirect?: string };
    router.push(data.redirect ?? "/login");
    router.refresh();
  }

  return (
    <PhoneGuessContext.Provider value={phoneGuess}>
    <div className="flex min-h-screen bg-background">
      <Sidebar
        restricted={restricted}
        storeName={storeName}
        open={open}
        onClose={() => setOpen(false)}
        collapsed={collapsed}
        onToggleCollapsed={toggleCollapsed}
      />
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 border-b border-border bg-surface/90 pt-[var(--safe-top)] backdrop-blur md:bg-surface/80">
          <div className="flex h-14 items-center justify-between gap-3 px-4 md:h-16 lg:px-6">
            {/* Tablets keep the sidebar drawer; phones navigate with the bottom bar instead. */}
            <button
              className="hidden h-9 w-9 items-center justify-center rounded-full bg-surface-muted text-foreground md:flex lg:hidden"
              onClick={() => setOpen(true)}
              aria-label="Menyu"
            >
              <Menu size={18} />
            </button>
            <div className="min-w-0 flex-1">
              {page && (
                <>
                  <h1 className="truncate text-lg font-bold leading-tight md:text-base">{page.title}</h1>
                  <p className="hidden truncate text-xs text-muted md:block">{page.subtitle}</p>
                </>
              )}
            </div>
            <div className="flex items-center gap-2">
              {!restricted && <DeliveryBell />}
              <div className="hidden md:block">
                <ThemeToggle />
              </div>
              <div className="hidden items-center gap-2 rounded-full bg-surface-muted py-1 pl-1 pr-3 md:flex">
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-accent text-xs font-bold text-accent-foreground">
                  {userName.slice(0, 1).toUpperCase()}
                </span>
                <span className="text-sm font-medium">{userName}</span>
              </div>
              <button
                onClick={logout}
                className="hidden h-9 w-9 items-center justify-center rounded-full bg-surface-muted text-foreground hover:text-danger md:flex"
                aria-label="Chiqish"
                title="Chiqish"
              >
                <LogOut size={16} />
              </button>
              {/* Employees have no bottom bar, so their account menu opens from here. */}
              {restricted && (
                <button
                  onClick={() => setMoreOpen(true)}
                  className="tap flex h-10 w-10 items-center justify-center rounded-full bg-surface-muted text-foreground md:hidden"
                  aria-label="Menyu"
                >
                  <MoreVertical size={18} />
                </button>
              )}
            </div>
          </div>
        </header>
        <main
          className={cn(
            "flex-1 p-4 lg:p-6",
            restricted
              ? "pb-[calc(1rem+var(--safe-bottom))] md:pb-4 lg:pb-6"
              : "pb-[calc(var(--bottom-nav-h)+var(--safe-bottom)+1rem)] md:pb-4 lg:pb-6"
          )}
        >
          {children}
        </main>
        {!restricted && <DeliveryReminders />}
      </div>
      {!restricted && <BottomNav onMore={() => setMoreOpen(true)} moreOpen={moreOpen} />}
      <MoreSheet
        open={moreOpen}
        onClose={() => setMoreOpen(false)}
        storeName={storeName}
        userName={userName}
        restricted={restricted}
        onLogout={logout}
      />
    </div>
    </PhoneGuessContext.Provider>
  );
}
