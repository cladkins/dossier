import type { NextRequest } from "next/server";

import { openPagePhoto } from "@/lib/public-page/data";

/** The photo on a public page, for whoever may open the page: `?key=` is a private link's token. */
export async function GET(request: NextRequest, { params }: RouteContext<"/p/[slug]/photo">) {
  const { slug } = await params;
  const photo = await openPagePhoto(slug, request.nextUrl.searchParams.get("key"));
  if (!photo) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(photo.bytes), {
    headers: {
      "Content-Type": photo.type,
      // Asked for again on every visit: a page taken offline takes its photo along.
      "Cache-Control": "private, no-cache",
      "X-Robots-Tag": "noindex",
    },
  });
}
