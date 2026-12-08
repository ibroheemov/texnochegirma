"use client";

import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { BottomSheet } from "./BottomSheet";

export type SheetAction = {
  label: string;
  icon: LucideIcon;
  onClick: () => void;
  danger?: boolean;
  disabled?: boolean;
  hidden?: boolean;
};

/** Phone menu of actions (the touch replacement for ⋮ dropdowns): one large row per action. */
export function ActionSheet({
  open,
  onClose,
  title,
  description,
  actions,
  header,
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  actions: SheetAction[];
  /** Optional content above the actions, e.g. a product preview. */
  header?: ReactNode;
}) {
  return (
    <BottomSheet open={open} onClose={onClose} title={title} description={description} bodyClassName="flex flex-col gap-3">
      {header}
      <div className="flex flex-col divide-y divide-border overflow-hidden rounded-2xl border border-border">
        {actions
          .filter((action) => !action.hidden)
          .map((action) => (
            <button
              key={action.label}
              type="button"
              disabled={action.disabled}
              onClick={() => {
                onClose();
                action.onClick();
              }}
              className={cn(
                "tap flex min-h-[52px] w-full items-center gap-3 px-4 text-left text-[15px] font-medium active:bg-surface-muted disabled:opacity-40",
                action.danger && "text-danger"
              )}
            >
              <span
                className={cn(
                  "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl",
                  action.danger ? "bg-danger-soft" : "bg-surface-muted"
                )}
              >
                <action.icon size={18} />
              </span>
              {action.label}
            </button>
          ))}
      </div>
    </BottomSheet>
  );
}
