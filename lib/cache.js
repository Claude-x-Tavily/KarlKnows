import { unstable_cache } from "next/cache";

// Two layers: per-instance memory (instant on a warm function) + Vercel's shared Data Cache.
const mem = new Map();

export async function cached(key, ttlSec, fn) {
  const hit = mem.get(key);
  if (hit && Date.now() - hit.t < ttlSec * 1000) return hit.v;
  let v, made;
  try {
    v = await unstable_cache(async () => (made = await fn()), ["karl2", key], { revalidate: ttlSec })();
    // A `degraded` result (an upstream couldn't be checked) is still stored, so it replaces the older
    // good entry instead of letting that be served for the whole outage. It is never reused: retry live.
    if (v?.degraded && v !== made) v = await fn();
  } catch (e) {
    console.error("cache fallback", key, e.message);
    v = await fn();
  }
  if (v && !v.error && !v.degraded) mem.set(key, { v, t: Date.now() });
  return v;
}

export const norm = (s) => String(s || "").trim().toLowerCase().replace(/\s+/g, " ").slice(0, 200);

// CDN caching for GET feeds: serve instantly, refresh in the background.
export const cdn = (sMax = 300) => ({ "Cache-Control": `public, max-age=120, s-maxage=${sMax}, stale-while-revalidate=1800` });

// Wrap a route handler so identical requests are answered from cache.
// Keeps the (req) => Response signature, so other routes can still import and call it.
export function cachedRoute(raw, { ttl = 600, method = "GET", cdnMaxAge = 0 } = {}) {
  return async function (req) {
    let key;
    if (method === "GET") {
      const u = new URL(req.url);
      u.searchParams.sort();
      key = u.pathname + "?" + norm(u.searchParams.toString());
    } else {
      const body = await req.clone().json().catch(() => ({}));
      key = new URL(req.url).pathname + ":" + norm(JSON.stringify(body, Object.keys(body).sort()));
    }
    try {
      const data = await cached(key, ttl, async () => {
        const r = await raw(req);
        const j = await r.json();
        if (r.status >= 400 || j?.error) throw new Error(j?.error || "upstream " + r.status);
        return j;
      });
      const headers = data?.degraded ? { "Cache-Control": "no-store" } : cdnMaxAge ? cdn(cdnMaxAge) : {};
      return Response.json(data, { headers });
    } catch (e) {
      return Response.json({ error: String(e.message || e) }, { status: 500 });
    }
  };
}

// GET twin of a POST route: /api/x?b=<json body>. GET responses are CDN-cacheable, POSTs are not,
// so repeated questions (demo inputs, popular neighborhoods) come back instantly from Vercel's edge.
export function getFromBody(postHandler, cdnMaxAge = 900) {
  return async function (req) {
    const u = new URL(req.url);
    const b = u.searchParams.get("b") || "{}"; // ?v= only versions the CDN key
    const r = await postHandler(new Request(u.origin + u.pathname, { method: "POST", headers: { "Content-Type": "application/json" }, body: b }));
    const j = await r.json();
    return Response.json(j, { status: r.status, headers: r.status < 400 && !j?.error ? cdn(cdnMaxAge) : {} });
  };
}
