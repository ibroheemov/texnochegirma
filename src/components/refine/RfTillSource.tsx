"use client";

import { FROM_TILL_LABEL, OUTSIDE_TILL_HINT, OUTSIDE_TILL_LABEL, TILL_SOURCE_LABEL } from "@/lib/tillSource";
import { RfField, RfSegment } from "./RfModal";

/** New design choice between money from the till and money from elsewhere. */
export function RfTillSource({ outsideTill, onChange }: { outsideTill: boolean; onChange: (value: boolean) => void }) {
  return (
    <RfField label={TILL_SOURCE_LABEL} group help={outsideTill ? OUTSIDE_TILL_HINT : undefined}>
      <RfSegment
        value={outsideTill ? "outside" : "till"}
        onChange={(next) => onChange(next === "outside")}
        ariaLabel={TILL_SOURCE_LABEL}
        options={[
          ["till", FROM_TILL_LABEL],
          ["outside", OUTSIDE_TILL_LABEL],
        ]}
      />
    </RfField>
  );
}
