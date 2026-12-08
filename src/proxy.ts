import { NextResponse, type NextRequest } from "next/server";
import { jwtVerify } from "jose";
import { prisma } from "@/lib/prisma";
import { billingStatusOf } from "@/lib/billing";

const secret = new TextEncoder().encode(process.env.SESSION_SECRET ?? "dev-secret-change-me");

/**
 * Employee accounts (role EMPLOYEE) may only: open Kassa, sell
 * (products/customers lookups, sale drafts, POST /api/sales), open and close their shift, and mark their OWN
 * attendance.
 * Everything else under /admin and /api is admin/cashier-only.
 */
function employeeMayCall(method: string, path: string, employeeId: string): boolean {
  if (path.startsWith("/api/auth/") && !path.startsWith("/api/auth/password") && !path.startsWith("/api/auth/phone")) return true;
  if (path === "/api/products") return method === "GET";
  if (path === "/api/customers") return method === "GET" || method === "POST";
  if (path === "/api/sales") return method === "POST";
  if (path === "/api/sale-drafts") return method === "GET" || method === "POST";
  if (/^\/api\/sale-drafts\/[^/]+$/.test(path)) return true;
  if (path === "/api/shifts/current") return method === "GET";
  // Opening, and closing (lib/shift.ts lets an employee close only their own). The shift history stays admin-only.
  if (path === "/api/shifts" || /^\/api\/shifts\/[^/]+\/close$/.test(path)) return method === "POST";
  if (path === `/api/employees/${employeeId}/attendance`) return method === "POST" || method === "PATCH";
  return false;
}

// Saving stays possible here even when the subscription has run out: signing in and out, paying, and the platform
// admin (which has its own session and is not the store's).
const BILLING_EXEMPT = ["/api/auth/", "/api/billing", "/api/platform/"];

/** True when the store's subscription ran out past its grace period: nothing may be saved until it is paid. */
async function isReadOnly(storeId: string) {
  const [sub, settings] = await Promise.all([
    prisma.subscription.findUnique({ where: { storeId }, select: { free: true, paidUntil: true } }),
    prisma.billingSettings.findUnique({ where: { id: 1 }, select: { graceDays: true } }),
  ]);
  return billingStatusOf(sub, settings ?? { graceDays: 7 }).state === "readOnly";
}

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const token = req.cookies.get("savdo_session")?.value;
  if (!token) return NextResponse.next();

  let role: string | undefined;
  let employeeId: string | undefined;
  let storeId: string | undefined;
  try {
    const { payload } = await jwtVerify(token, secret);
    role = payload.role as string | undefined;
    employeeId = payload.employeeId as string | undefined;
    storeId = payload.storeId as string | undefined;
  } catch {
    return NextResponse.next();
  }

  // Read-only after the grace period: every page and list still opens, but any change is refused.
  const writes = req.method !== "GET" && req.method !== "HEAD";
  if (writes && storeId && pathname.startsWith("/api/") && !BILLING_EXEMPT.some((p) => pathname.startsWith(p))) {
    if (await isReadOnly(storeId)) {
      return NextResponse.json(
        { error: "Obuna muddati tugagan: to'lov qilinmaguncha o'zgartirish kiritib bo'lmaydi (Sozlamalar → Obuna)", billing: "readOnly" },
        { status: 402 }
      );
    }
  }

  if (role !== "EMPLOYEE" || !employeeId) return NextResponse.next();

  if (pathname.startsWith("/api/")) {
    if (employeeMayCall(req.method, pathname, employeeId)) return NextResponse.next();
    return NextResponse.json({ error: "Ruxsat yo'q" }, { status: 403 });
  }
  // Pages: only Kassa.
  if (pathname !== "/admin") return NextResponse.redirect(new URL("/admin", req.url));
  return NextResponse.next();
}

export const config = {
  matcher: ["/admin/:path*", "/api/((?!public|telegram).*)"],
};
