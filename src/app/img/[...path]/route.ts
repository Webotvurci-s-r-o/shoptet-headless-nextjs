import "server-only";
import type { NextRequest } from "next/server";
import { EDGE_IMAGE_FORMATS } from "@/config/images";
import { edgeCacheControl, optimizerPath, parseEdgeImagePath } from "@/lib/image/edge";

export const dynamic = "force-dynamic";

/** The server's own address (set by `next start` / `next dev`; server actions use it for self-requests too). */
const SELF_ORIGIN = () => process.env.__NEXT_PRIVATE_ORIGIN || `http://localhost:${process.env.PORT || 3000}`;
const TIMEOUT_MS = 20_000;

function fail(status: number): Response {
  return new Response(status === 400 ? "Bad Request" : "Image unavailable", {
    status,
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
  });
}

/**
 * `/img/<w>/<q>/<source>/<path>.avif|.webp` (PERF-6): the built-in optimizer behind a URL with a file extension, so
 * Cloudflare caches it. Parameters are validated against next.config.ts (src/lib/image/edge.ts), the format is
 * fixed by the extension (no `Accept` negotiation, one cache entry per URL), the optimizer then applies its own
 * remote/local patterns and disk cache. Rate limit and noindex: src/proxy.ts (same bucket as `/_next/image`).
 */
export async function GET(request: NextRequest): Promise<Response> {
  if (request.nextUrl.search) return fail(400);
  const parsed = parseEdgeImagePath(request.nextUrl.pathname);
  if (!parsed) return fail(400);
  const type = EDGE_IMAGE_FORMATS[parsed.format];
  const upstream = await fetch(new URL(optimizerPath(parsed), SELF_ORIGIN()), {
    headers: { Accept: type },
    cache: "no-store",
    signal: AbortSignal.timeout(TIMEOUT_MS),
  }).catch(() => null);
  if (!upstream) return fail(502);
  if (!upstream.ok || upstream.headers.get("content-type") !== type) {
    await upstream.body?.cancel();
    return fail(upstream.status >= 400 && upstream.status < 500 ? upstream.status : 502);
  }
  // Buffered (optimised images are small) so the response has a Content-Length.
  const body = await upstream.arrayBuffer();
  const headers = new Headers({
    "Content-Type": type,
    "Cache-Control": edgeCacheControl(parsed.source),
    "Content-Security-Policy": "script-src 'none'; frame-src 'none'; sandbox;",
  });
  headers.set("Content-Length", String(body.byteLength));
  const cache = upstream.headers.get("x-nextjs-cache");
  if (cache) headers.set("X-Nextjs-Cache", cache);
  return new Response(body, { status: 200, headers });
}
