import { getOutages } from "@/lib/outages";

export const maxDuration = 60;

export async function GET() {
  try {
    return Response.json(await getOutages());
  } catch (e) {
    console.error(e);
    return Response.json({ error: String(e.message || e) }, { status: 500 });
  }
}
