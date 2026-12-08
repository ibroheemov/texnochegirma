"use client";

import { X } from "lucide-react";
import { type ReactNode, useEffect, useId, useRef, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/cn";

// Escape and the back gesture close only the top-most open sheet.
const openStack: string[] = [];
let scrollLocks = 0;
const noopSubscribe = () => () => {};

function lockScroll() {
  if (scrollLocks++ === 0) document.documentElement.style.overflow = "hidden";
}
function unlockScroll() {
  if (--scrollLocks <= 0) {
    scrollLocks = 0;
    document.documentElement.style.overflow = "";
  }
}

/**
 * Phones (< 768px): a sheet that slides up from the bottom, with a drag handle (swipe down to close),
 * safe-area padding and an optional sticky footer. `size="full"` makes it a full-screen page instead.
 * Wider screens: a centred dialog, the same as the app's old Modal.
 */
export function BottomSheet({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  size = "auto",
  desktopClassName = "md:max-w-md",
  bodyClassName,
  busy = false,
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  /** Sticky action row under the scrolling body. */
  footer?: ReactNode;
  /** "auto": as tall as its content (max 92% of the screen). "full": full-screen on phones. */
  size?: "auto" | "full";
  /** Width of the desktop dialog, e.g. "md:max-w-2xl". */
  desktopClassName?: string;
  bodyClassName?: string;
  /** While true, the overlay, Escape and swipe do not close the sheet. */
  busy?: boolean;
}) {
  const id = useId();
  const titleId = `${id}-title`;
  const panelRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  const busyRef = useRef(busy);
  const drag = useRef<{ startY: number; startT: number; dy: number } | null>(null);
  // The portal needs document.body, so render nothing on the server and during hydration.
  const mounted = useSyncExternalStore(noopSubscribe, () => true, () => false);

  useEffect(() => {
    closeRef.current = onClose;
    busyRef.current = busy;
  });

  useEffect(() => {
    if (!open) return;
    openStack.push(id);
    lockScroll();
    function onKey(event: KeyboardEvent) {
      if (event.key !== "Escape" || openStack[openStack.length - 1] !== id) return;
      event.stopPropagation();
      if (!busyRef.current) closeRef.current();
    }
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      const index = openStack.lastIndexOf(id);
      if (index >= 0) openStack.splice(index, 1);
      unlockScroll();
    };
  }, [open, id]);

  // Keep the focused field visible above the on-screen keyboard (iOS overlays it instead of resizing).
  function onFocusIn(event: React.FocusEvent) {
    const target = event.target as HTMLElement;
    if (!target.matches("input, textarea, select") || window.innerWidth >= 768) return;
    window.setTimeout(() => target.scrollIntoView({ block: "center", behavior: "smooth" }), 300);
  }

  function onPointerDown(event: React.PointerEvent) {
    if (window.innerWidth >= 768 || size === "full" || busyRef.current) return;
    drag.current = { startY: event.clientY, startT: performance.now(), dy: 0 };
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
  }
  function onPointerMove(event: React.PointerEvent) {
    const state = drag.current;
    const panel = panelRef.current;
    if (!state || !panel) return;
    state.dy = Math.max(0, event.clientY - state.startY);
    panel.style.animation = "none";
    panel.style.transition = "none";
    panel.style.transform = `translateY(${state.dy}px)`;
  }
  function onPointerUp() {
    const state = drag.current;
    const panel = panelRef.current;
    drag.current = null;
    if (!state || !panel) return;
    const velocity = state.dy / Math.max(1, performance.now() - state.startT);
    panel.style.transition = "transform 220ms cubic-bezier(0.32, 0.72, 0, 1)";
    if (state.dy > 120 || (state.dy > 40 && velocity > 0.5)) {
      panel.style.transform = "translateY(100%)";
      window.setTimeout(() => closeRef.current(), 200);
    } else {
      panel.style.transform = "";
    }
  }

  if (!open || !mounted) return null;

  const full = size === "full";

  return createPortal(
    <div
      className="anim-fade-in fixed inset-0 z-50 flex items-end justify-center bg-black/50 md:items-center md:p-4"
      onClick={() => !busy && onClose()}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(event) => event.stopPropagation()}
        onFocus={onFocusIn}
        className={cn(
          "anim-sheet flex w-full flex-col bg-surface shadow-xl md:max-h-[85vh] md:rounded-[var(--radius-card)] md:border md:border-border",
          full ? "h-[100dvh] pt-[var(--safe-top)] md:h-auto md:pt-0" : "max-h-[92dvh] rounded-t-[22px]",
          desktopClassName
        )}
      >
        <div
          className={cn("shrink-0 touch-none md:touch-auto", !full && "cursor-grab md:cursor-auto")}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
        >
          {!full && (
            <div className="flex justify-center pb-1 pt-2.5 md:hidden" aria-hidden="true">
              <span className="h-1.5 w-10 rounded-full bg-border" />
            </div>
          )}
          <div
            className={cn(
              "flex items-start gap-3 px-5 pb-3 pt-2 md:border-b md:border-border md:py-4",
              full && "border-b border-border py-3"
            )}
          >
            <div className="min-w-0 flex-1">
              <h2 id={titleId} className="text-base font-semibold leading-snug md:text-sm">
                {title}
              </h2>
              {description && <p className="mt-0.5 text-sm text-muted md:text-xs">{description}</p>}
            </div>
            <button
              type="button"
              onClick={onClose}
              disabled={busy}
              aria-label="Yopish"
              className="tap -mr-2 -mt-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-muted hover:bg-surface-muted hover:text-foreground disabled:opacity-40 md:-mr-1 md:h-8 md:w-8"
            >
              <X size={20} />
            </button>
          </div>
        </div>
        <div
          className={cn(
            "min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-5 md:p-5",
            full && "pt-4",
            !footer && "pb-[calc(1.25rem+var(--safe-bottom))] md:pb-5",
            bodyClassName
          )}
        >
          {children}
        </div>
        {footer && (
          <div className="shrink-0 border-t border-border bg-surface px-5 pb-[calc(0.75rem+var(--safe-bottom))] pt-3 md:rounded-b-[var(--radius-card)] md:pb-3">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}
