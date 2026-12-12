import { hasCommunityDb, sbGet } from "@/lib/communityDb";

// Safety check-in heatmap feed for the live map: per-neighborhood counts of "safe" and "need help" in the last 3 days.
// No names or user ids. Shape: { points: [{ community_id, name, lat, lng, safe, need_help, last_checkin_at }] }
export const dynamic = "force-dynamic";
export async function GET() {
  if (!hasCommunityDb()) return Response.json({ points: [] });
  try {
    const points = await sbGet("community_checkin_heat?select=*");
    return Response.json({ points }, { headers: { "Cache-Control": "public, max-age=15, s-maxage=15" } });
  } catch (e) {
    return Response.json({ points: [], error: String(e.message || e) });
  }
}
