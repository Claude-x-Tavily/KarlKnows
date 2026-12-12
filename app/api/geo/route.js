import { suggest, reverse } from "@/lib/geo";

// GET /api/geo?q=2400 mis       -> { suggestions: [{label, lat, lng, kind}] }
// GET /api/geo?lat=..&lng=..    -> { place: {label, lat, lng} } or { outside: true }
export async function GET(req) {
  const p = new URL(req.url).searchParams;
  if (p.has("lat") && p.has("lng")) {
    const lat = Number(p.get("lat")), lng = Number(p.get("lng"));
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return Response.json({ error: "bad coords" }, { status: 400 });
    const place = await reverse(lat, lng);
    return Response.json(place ? { place } : { outside: true });
  }
  const q = (p.get("q") || "").trim().slice(0, 100);
  if (q.length < 2) return Response.json({ suggestions: [] });
  return Response.json({ suggestions: await suggest(q) });
}
