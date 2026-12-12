import { dbRecent, redact } from "@/lib/db";

export const dynamic = "force-dynamic";

// Recent rumor checks, shown to everyone: only what the list needs, with contact details and addresses removed
// (also from rows saved before this was done on the way in).
export async function GET() {
  const rows = await dbRecent("rumor_checks", 8);
  const rumors = (Array.isArray(rows) ? rows : []).map(({ id, claim, verdict, created_at }) => ({ id, claim: redact(claim || ""), verdict, created_at }));
  return Response.json({ rumors }, { headers: { "Cache-Control": "no-store" } });
}
