/**
 * Filter chips (period, status, category). Desktop keeps the original small pill; phones get a 36px chip with the
 * active one filled, matching the Kassa and Ombor chips.
 */
export const CHIP =
  "tap shrink-0 rounded-full border border-border font-medium text-muted h-9 px-3.5 text-sm md:h-auto md:px-3 md:py-1.5 md:text-xs";
export const CHIP_ACTIVE =
  "border-accent bg-accent-soft text-accent max-md:border-foreground max-md:bg-foreground max-md:text-background";

/** A row of chips: one swipeable line on phones (bleeding to the card edge), wrapping from md up. */
export const CHIP_ROW =
  "no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 md:mx-0 md:flex-wrap md:overflow-visible md:px-0";
