"use client";

import type { ReactNode } from "react";
import { BottomSheet } from "./BottomSheet";

/**
 * The app's standard dialog: centred on tablets and desktop, a bottom sheet on phones.
 * `size="full"` opens a full-screen page on phones (long forms); `width` sets the desktop dialog width.
 */
export function Modal({
  open,
  onClose,
  title,
  children,
  footer,
  size,
  width,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  footer?: ReactNode;
  size?: "auto" | "full";
  width?: string;
}) {
  return (
    <BottomSheet open={open} onClose={onClose} title={title} footer={footer} size={size} desktopClassName={width}>
      {children}
    </BottomSheet>
  );
}
