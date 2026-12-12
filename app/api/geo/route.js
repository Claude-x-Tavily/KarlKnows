import { geocode, suggest, reverse } from "@/lib/geo";
import { fail, NO_STORE } from "@/lib/cache";

// Addresses and locations are personal: nothing here may be stored by browsers or CDNs.
// POST {q} | {suggest} | {lat, lng} keeps them out of the URL; GET with the same names still works.
// q              -> {lat, lng, ...} single best match for map pins
// suggest        -> { suggestions: [{label, lat, lng, kind}] } typeahead
// lat and lng    -> { place: {label, lat, lng} } or { outside: true }
const json = (body) => Response.json(body, { headers: NO_STORE });

async function lookup(p) {
  try {
    if (p.lat != null && p.lng != null) {
      const lat = Number(p.lat), lng = Number(p.lng);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return fail(null, "That location couldn't be read. Type the address instead.", 400);
      const place = await reverse(lat, lng);
      return json(place ? { place } : { outside: true });
    }
    if (p.suggest != null) {
      const q = String(p.suggest).trim().slice(0, 100);
      return json({ suggestions: q.length < 2 ? [] : await suggest(q) });
    }
    return json((await geocode(String(p.q || "").slice(0, 200))) || {});
  } catch (e) {
    return fail(e, "Address lookup isn't working right now. Please try again.");
  }
}

export const GET = (req) => lookup(Object.fromEntries(new URL(req.url).searchParams));
export const POST = async (req) => lookup((await req.json().catch(() => null)) || {});
