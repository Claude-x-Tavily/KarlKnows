import { getOutages } from "@/lib/outages";
import { fail } from "@/lib/cache";

export const maxDuration = 60;

export async function GET() {
  try {
    return Response.json(await getOutages());
  } catch (e) {
    return fail(e, "Couldn't read the outage pages just now. Check the PG&E outage map, or try again in a few minutes.");
  }
}
