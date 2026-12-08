/** Rough phone check from a User-Agent header (tablets and desktops return false). */
export function isPhoneUserAgent(ua: string | null | undefined) {
  if (!ua) return false;
  return /Android.+Mobile|iPhone|iPod|Windows Phone|Mobile Safari(?!.*iPad)/i.test(ua) && !/iPad|Tablet/i.test(ua);
}
