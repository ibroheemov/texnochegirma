"use client";

import { useEffect, useRef, useState } from "react";
import { MoreVertical } from "lucide-react";
import { cn } from "@/lib/cn";
import type { SheetAction } from "./ActionSheet";
import { Portal } from "./Portal";

const ITEM_HEIGHT = 44;
// Room kept free under the menu for the phone's bottom navigation bar.
const BOTTOM_RESERVE = 90;

type Position = { right: number; top?: number; bottom?: number };

/**
 * A ⋮ button with a small pop-up list of actions beside it. The list is portalled and fixed, so a scrolling table
 * can't clip it; it opens upwards when there is no room below, and closes on an outside press, Escape or scroll.
 */
export function ActionMenu({ label, actions, className }: { label: string; actions: SheetAction[]; className?: string }) {
  const [position, setPosition] = useState<Position | null>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const open = position !== null;
  const visible = actions.filter((action) => !action.hidden);

  function toggle() {
    if (open) return setPosition(null);
    const rect = buttonRef.current!.getBoundingClientRect();
    const right = window.innerWidth - rect.right;
    const fitsBelow = rect.bottom + visible.length * ITEM_HEIGHT + BOTTOM_RESERVE < window.innerHeight;
    setPosition(fitsBelow ? { right, top: rect.bottom + 4 } : { right, bottom: window.innerHeight - rect.top + 4 });
  }

  useEffect(() => {
    if (!open) return;
    const close = () => setPosition(null);
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!menuRef.current?.contains(target) && !buttonRef.current?.contains(target)) close();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      close();
      buttonRef.current?.focus();
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
    };
  }, [open]);

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        onClick={toggle}
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        className={cn("inline-flex items-center justify-center bg-surface-muted text-foreground hover:text-accent", className)}
      >
        <MoreVertical size={18} />
      </button>
      {position && (
        <Portal>
          <div
            ref={menuRef}
            role="menu"
            style={position}
            className="fixed z-50 w-48 overflow-hidden rounded-lg border border-border bg-surface py-1 shadow-lg"
          >
            {visible.map((action) => (
              <button
                key={action.label}
                type="button"
                role="menuitem"
                disabled={action.disabled}
                onClick={() => {
                  setPosition(null);
                  action.onClick();
                }}
                className={cn(
                  "flex h-11 w-full items-center gap-2.5 px-3 text-left text-sm font-medium hover:bg-surface-muted disabled:opacity-40",
                  action.danger && "text-danger"
                )}
              >
                <action.icon size={16} className="shrink-0" />
                {action.label}
              </button>
            ))}
          </div>
        </Portal>
      )}
    </>
  );
}
