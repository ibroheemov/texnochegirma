"use client";

import { type ReactNode, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";

const noopSubscribe = () => () => {};

/**
 * Renders children at the end of <body>. Full-screen overlays (camera, scanner, photo viewer) use it so they open
 * above whatever sheet launched them: sheets are portalled too, and the later portal paints on top.
 */
export function Portal({ children }: { children: ReactNode }) {
  const mounted = useSyncExternalStore(noopSubscribe, () => true, () => false);
  return mounted ? createPortal(children, document.body) : null;
}
