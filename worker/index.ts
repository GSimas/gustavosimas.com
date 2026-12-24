// Cloudflare Worker: static files are served straight from dist/ and only
// /api/* gets here (see run_worker_first in wrangler.jsonc).
import faq from "../tavo/faq.md";
import links from "../tavo/links.md";
import { handlePosts } from "./posts.ts";
import { handleTavo } from "./tavo.ts";

type Env = { TAVO_LIMIT: { limit(options: { key: string }): Promise<{ success: boolean }> } };
type Context = { waitUntil(promise: Promise<unknown>): void };

const json = (status: number, error: string) => Response.json({ error }, { status, headers: { "cache-control": "no-store" } });

// Kept in Cloudflare's cache for as long as s-maxage says, so readers rarely wait on Medium.
async function cachedPosts(request: Request, ctx: Context) {
  const cache = (caches as unknown as { default: Cache }).default;
  const key = new URL("/api/posts", request.url).href;
  const hit = await cache.match(key);
  if (hit) return hit;
  const response = await handlePosts();
  if (response.ok) ctx.waitUntil(cache.put(key, response.clone()));
  return response;
}

export default {
  async fetch(request: Request, env: Env, ctx: Context): Promise<Response> {
    const { pathname } = new URL(request.url);
    if (pathname === "/api/posts") {
      return request.method === "GET" ? cachedPosts(request, ctx) : json(405, "method not allowed");
    }
    if (pathname === "/api/tavo") {
      const { success } = await env.TAVO_LIMIT.limit({ key: request.headers.get("cf-connecting-ip") ?? "unknown" });
      return success ? handleTavo(request, { faq, links }) : json(429, "rate limited");
    }
    return json(404, "not found");
  },
};
