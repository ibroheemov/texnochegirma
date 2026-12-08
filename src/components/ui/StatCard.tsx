import { Eye, EyeOff, LucideIcon, Pencil } from "lucide-react";
import { Card } from "./Card";
import { cn } from "@/lib/cn";

export function StatCard({
  label,
  value,
  icon: Icon,
  delta,
  deltaLabel,
  deltaTone = "accent",
  onClick,
  masked,
  onToggleMask,
  onEdit,
}: {
  label: string;
  value: string;
  icon: LucideIcon;
  delta?: string;
  deltaLabel?: string;
  deltaTone?: "accent" | "danger";
  onClick?: () => void;
  masked?: boolean;
  onToggleMask?: () => void;
  /** Shows a pencil button for changing the value. */
  onEdit?: () => void;
}) {
  return (
    <Card
      className={cn("stat-tile min-w-0 p-3.5 md:p-5", onClick && "tap cursor-pointer text-left transition hover:brightness-110")}
      onClick={onClick}
      role={onClick ? "button" : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={
        onClick
          ? (e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onClick();
              }
            }
          : undefined
      }
    >
      <div className="flex items-start justify-between gap-1">
        <span className="min-w-0 text-xs font-semibold text-white/85 md:text-sm">{label}</span>
        <div className="flex items-center gap-1">
          {onEdit && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onEdit();
              }}
              className="-m-1 flex h-8 w-8 items-center justify-center rounded-full text-white/85 transition-colors hover:bg-white/20 hover:text-white max-md:h-10 max-md:w-10 md:m-0"
              aria-label={`${label}ni o'zgartirish`}
            >
              <Pencil size={16} />
            </button>
          )}
          {onToggleMask && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleMask();
              }}
              className="-m-1 flex h-8 w-8 items-center justify-center rounded-full text-white/85 transition-colors hover:bg-white/20 hover:text-white max-md:h-10 max-md:w-10 md:m-0"
              aria-label={masked ? "Summani ko'rsatish" : "Summani yashirish"}
            >
              {masked ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          )}
          <span className="hidden h-10 w-10 items-center justify-center rounded-full bg-white/20 text-white md:flex">
            <Icon size={18} />
          </span>
        </div>
      </div>
      <div className="mt-2 break-words text-lg font-bold leading-tight text-white md:mt-3 md:text-[28px] md:leading-none">
        {masked ? "••••••" : value}
      </div>
      {delta && (
        <>
          <div className="my-2 border-t border-dashed border-white/35 md:my-4" />
          <div className="text-[11px] text-white/85 md:text-xs">
            <span
              className={cn(
                "font-semibold",
                deltaTone === "accent" ? "text-white" : "rounded bg-white px-1.5 py-0.5 text-danger"
              )}
            >
              {delta}
            </span>{" "}
            {deltaLabel}
          </div>
        </>
      )}
    </Card>
  );
}
