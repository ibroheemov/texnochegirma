import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

// Serves one product photo as a real image so the browser can cache it (the list pages only carry this URL).
// Public on purpose: the storefront (/do-kon) shows the same photos. The `v` query is the product's imagesUpdatedAt,
// so a changed photo gets a new URL and the long cache is safe.
export async function GET(req: NextRequest, ctx: RouteContext<"/api/products/[id]/image">) {
  const { id } = await ctx.params;
  const index = Math.max(0, Number(new URL(req.url).searchParams.get("i") ?? 0) || 0);

  const product = await prisma.product.findUnique({ where: { id }, select: { imageUrl: true, images: true } });
  if (!product) return new NextResponse("Not found", { status: 404 });

  const list = Array.isArray(product.images) ? product.images.filter((u): u is string => typeof u === "string") : [];
  const source = list.length ? list[index] : index === 0 ? product.imageUrl : null;
  if (!source) return new NextResponse("Not found", { status: 404 });

  // A photo that was saved as a link, not as data, is just forwarded.
  const match = /^data:([^;,]+);base64,([\s\S]*)$/.exec(source);
  if (!match) return NextResponse.redirect(source, 307);

  return new NextResponse(Buffer.from(match[2], "base64"), {
    headers: {
      "Content-Type": match[1],
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}
