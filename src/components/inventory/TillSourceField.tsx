"use client";

import { Field } from "@/components/ui/Field";
import { cn } from "@/lib/cn";
import { FROM_TILL_LABEL, OUTSIDE_TILL_HINT, OUTSIDE_TILL_LABEL, TILL_SOURCE_LABEL } from "@/lib/tillSource";

/** Old design choice between money from the till and money from elsewhere. */
export function TillSourceField({ outsideTill, onChange }: { outsideTill: boolean; onChange: (value: boolean) => void }) {
  return (
    <Field label={TILL_SOURCE_LABEL}>
      <div className="grid grid-cols-2 gap-2">
        {[false, true].map((value) => (
          <button
            key={String(value)}
            type="button"
            aria-pressed={outsideTill === value}
            onClick={() => onChange(value)}
            className={cn(
              "h-10 rounded-lg border border-border text-sm font-medium text-muted",
              outsideTill === value && "border-accent bg-accent-soft text-accent"
            )}
          >
            {value ? OUTSIDE_TILL_LABEL : FROM_TILL_LABEL}
          </button>
        ))}
      </div>
      {outsideTill && <p className="mt-1 text-xs text-muted">{OUTSIDE_TILL_HINT}</p>}
    </Field>
  );
}
