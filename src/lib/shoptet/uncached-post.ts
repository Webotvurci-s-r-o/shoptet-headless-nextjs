import "server-only";
import { request } from "node:https";

export interface UncachedResponse {
  status: number;
  body: string;
}

/**
 * POST over plain `node:https`, outside Next's patched `fetch`.
 *
 * Why: during `next build` a `fetch` without cache options is still written to the data cache
 * ("implicit build-time cache", shared between workers and kept in `.next/cache` between builds).
 * A cached token exchange then hands out an access token that expired long ago (tokens live 15 min,
 * the entry lived for the page revalidate of 1 h), and even the forced refresh after a 401 hits the
 * same entry. `cache: "no-store"` would avoid that but opts every page out of static rendering.
 */
export function uncachedPost(url: string, headers: Record<string, string>, timeoutMs = 10_000): Promise<UncachedResponse> {
  return new Promise((resolve, reject) => {
    const req = request(url, { method: "POST", headers: { ...headers, "Content-Length": "0" } }, (res) => {
      const chunks: Buffer[] = [];
      res.on("data", (c: Buffer) => chunks.push(c));
      res.on("end", () => resolve({ status: res.statusCode ?? 0, body: Buffer.concat(chunks).toString("utf8") }));
      res.on("error", reject);
    });
    req.setTimeout(timeoutMs, () => req.destroy(new Error(`POST ${new URL(url).pathname} timed out`)));
    req.on("error", reject);
    req.end();
  });
}
