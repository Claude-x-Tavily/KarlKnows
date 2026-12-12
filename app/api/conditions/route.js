import { getConditions } from "@/lib/conditions";

export const dynamic = "force-dynamic";

export async function GET() {
  const data = await getConditions();
  const failed = data.quakes.error || data.tides.error;
  // Short CDN cache only: this is live data. Never cache a failure.
  return Response.json(data, {
    headers: { "Cache-Control": failed ? "no-store" : "public, max-age=0, s-maxage=60, stale-while-revalidate=60" },
  });
}
