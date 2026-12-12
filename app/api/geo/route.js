import { geocode, suggest, reverse } from "@/lib/geo";

// GET /api/geo?q=Marina            -> {lat, lng, ...} single best match for map pins (edge-cached a day)
// GET /api/geo?suggest=2400 mis    -> { suggestions: [{label, lat, lng, kind}] } typeahead
// GET /api/geo?lat=..&lng=..       -> { place: {label, lat, lng} } or { outside: true }
export async function GET(req) {
  const p = new URL(req.url).searchParams;
  if (p.has("lat") && p.has("lng")) {
    const lat = Number(p.get("lat")), lng = Number(p.get("lng"));
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return Response.json({ error: "bad coords" }, { status: 400 });
    const place = await reverse(lat, lng);
    return Response.json(place ? { place } : { outside: true });
  }
  if (p.has("suggest")) {
    const q = (p.get("suggest") || "").trim().slice(0, 100);
    if (q.length < 2) return Response.json({ suggestions: [] });
    return Response.json({ suggestions: await suggest(q) });
  }
  const g = await geocode((p.get("q") || "").slice(0, 200));
  return Response.json(g || {}, { headers: { "Cache-Control": "public, s-maxage=86400, stale-while-revalidate=604800" } });
}
