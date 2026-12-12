// Public Supabase config served at runtime (anon key is public by design), so login works without a rebuild.
export const dynamic = "force-dynamic";
export async function GET() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || "";
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY || "";
  return Response.json({ supabase: url && anonKey ? { url, anonKey } : null });
}
