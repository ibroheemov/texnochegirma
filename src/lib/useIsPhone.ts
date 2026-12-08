"use client";

import { createContext, useContext, useSyncExternalStore } from "react";

/** Phones: below Tailwind's md breakpoint (768px), the same line the CSS uses. */
const QUERY = "(max-width: 767.98px)";

/** The server's guess from the request's user agent, provided once by the admin shell. */
export const PhoneGuessContext = createContext(false);

function subscribe(onChange: () => void) {
  const media = window.matchMedia(QUERY);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

/**
 * Whether the screen is phone-sized. The server render and hydration use the user-agent guess (`serverGuess`, or the
 * admin shell's PhoneGuessContext), so phones get the phone layout from the first paint; the real width takes over
 * right after.
 */
export function useIsPhone(serverGuess?: boolean) {
  const contextGuess = useContext(PhoneGuessContext);
  const guess = serverGuess ?? contextGuess;
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(QUERY).matches,
    () => guess
  );
}
