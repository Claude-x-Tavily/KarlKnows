import { geocode } from "@/lib/geo";
// Geocode an SF address or neighborhood for map pins. Cached at the edge for a day.
export async function GET(req) {
  const q = new URL(req.url).searchParams.get("q") || "";
  const g = await geocode(q.slice(0, 200));
  return Response.json(g || {}, { headers: { "Cache-Control": "public, s-maxage=86400, stale-while-revalidate=604800" } });
}
