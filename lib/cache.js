import { createHash } from "node:crypto";
import { unstable_cache } from "next/cache";

// Two layers: per-instance memory (instant on a warm function) + Vercel's shared Data Cache.
const mem = new Map();

export async function cached(key, ttlSec, fn) {
  const hit = mem.get(key);
  if (hit && Date.now() - hit.t < ttlSec * 1000) return hit.v;
  let v, made;
  try {
    v = await unstable_cache(async () => (made = await fn()), ["karl3", key], { revalidate: ttlSec })();
    // A `degraded` result (an upstream couldn't be checked) is still stored, so it replaces the older
    // good entry instead of letting that be served for the whole outage. It is never reused: retry live.
    if (v?.degraded && v !== made) v = await fn();
  } catch (e) {
    console.error("cache fallback", key.split(":")[0], e.message);
    v = await fn();
  }
  if (v && !v.error && !v.degraded) mem.set(key, { v, t: Date.now() });
  return v;
}

// JSON with object keys sorted at every depth, so equal inputs serialise the same way.
const stable = (v) => JSON.stringify(v, (_, x) => (x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x));
// Cache key from the FULL input. It is hashed, never cut short, and what a person typed never appears in it.
export const hashKey = (...parts) => createHash("sha256").update(stable(parts)).digest("hex");

export const NO_STORE = { "Cache-Control": "no-store" };
// Shared caching, for public feeds only (nothing a person typed).
export const cdn = (sMax = 300) => ({ "Cache-Control": `public, max-age=0, s-maxage=${sMax}, stale-while-revalidate=${sMax}` });

export const SORRY = "Karl couldn't finish that just now. Please try again in a moment.";
// Log the real cause; send a plain sentence with a next step.
export function fail(e, message = SORRY, status = 500) {
  if (e) console.error(e);
  return Response.json({ error: message }, { status, headers: NO_STORE });
}

// Wrap a route handler so identical requests are answered from the server's cache.
// Keeps the (req) => Response signature, so other routes can still import and call it.
// POST bodies are what a person typed: their responses are never stored by browsers or CDNs.
// cdnMaxAge applies only to GETs with no `area`, i.e. public feeds.
export function cachedRoute(raw, { ttl = 600, cdnMaxAge = 0 } = {}) {
  return async function (req) {
    const u = new URL(req.url);
    let input, shared = false;
    if (req.method === "GET") {
      u.searchParams.sort();
      input = [...u.searchParams];
      shared = !!cdnMaxAge && !u.searchParams.get("area");
    } else {
      input = await req.clone().json().catch(() => null);
      if (!input || typeof input !== "object") return fail(null, "Karl couldn't read that. Please try again.", 400);
    }
    try {
      const data = await cached(u.pathname + ":" + hashKey(input), ttl, async () => {
        const r = await raw(req);
        const j = await r.json();
        if (r.status >= 400 || j?.error) throw Object.assign(new Error(j?.error || "upstream " + r.status), { status: r.status, plain: j?.error });
        return j;
      });
      return Response.json(data, { headers: shared && !data?.degraded ? cdn(cdnMaxAge) : NO_STORE });
    } catch (e) {
      return fail(e.plain ? null : e, e.plain || SORRY, e.status >= 400 ? e.status : 500);
    }
  };
}
