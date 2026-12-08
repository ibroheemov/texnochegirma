"use client";

import { useEffect, useRef } from "react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn";

/**
 * A page's section tabs (Mijozlar, Moliya, Xodimlar).
 * Desktop: the wrapping pill bar. Phones: one row that scrolls sideways and stays under the app bar, with the
 * active tab kept in view.
 */
export function SectionTabs<T extends string>({
  tabs,
  value,
  onChange,
  label,
}: {
  tabs: { key: T; label: string; icon: LucideIcon }[];
  value: T;
  onChange: (key: T) => void;
  label: string;
}) {
  const barRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const active = barRef.current?.querySelector<HTMLElement>('[aria-selected="true"]');
    active?.scrollIntoView({ block: "nearest", inline: "center", behavior: "smooth" });
  }, [value]);

  return (
    <div
      ref={barRef}
      role="tablist"
      aria-label={label}
      className={cn(
        // Phones
        "no-scrollbar sticky top-[calc(3.5rem+var(--safe-top))] z-20 -mx-4 flex gap-1 overflow-x-auto border-b border-border bg-background/95 px-3 backdrop-blur",
        // Tablet and desktop: the original pill bar
        "md:static md:mx-0 md:flex-wrap md:gap-1.5 md:overflow-visible md:rounded-xl md:border md:bg-surface md:p-1.5 md:backdrop-blur-none"
      )}
    >
      {tabs.map((t) => {
        const active = value === t.key;
        return (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(t.key)}
            className={cn(
              "tap relative flex h-12 shrink-0 items-center gap-1.5 whitespace-nowrap px-3 text-sm font-medium text-muted transition-colors",
              "md:h-auto md:rounded-lg md:py-2",
              active && "text-accent md:bg-accent-soft"
            )}
          >
            <t.icon size={15} />
            {t.label}
            {active && (
              <span className="absolute inset-x-2 bottom-0 h-[3px] rounded-t-full bg-accent md:hidden" aria-hidden="true" />
            )}
          </button>
        );
      })}
    </div>
  );
}
