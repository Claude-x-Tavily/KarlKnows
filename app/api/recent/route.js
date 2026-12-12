import { dbRecent } from "@/lib/db";
export async function GET() {
  return Response.json({ rumors: await dbRecent("rumor_checks", 8) });
}
