import { getAir } from "@/lib/air";

// Nothing here is cached, so a failed source is retried on the very next request.
export const dynamic = "force-dynamic";

export async function GET() {
  const d = await getAir();
  const allFailed = d.air.error && d.heat.error && d.advisories.error;
  return Response.json(d, { status: allFailed ? 502 : 200, headers: { "Cache-Control": "no-store" } });
}
