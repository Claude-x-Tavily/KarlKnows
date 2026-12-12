// Server-side Supabase REST for communities (service role). Used only for Karl's own posts and the heat feed.
const URL_ = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
export const hasCommunityDb = () => !!(URL_ && KEY);
const H = () => ({ apikey: KEY, Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" });

export async function sbGet(path) {
  const r = await fetch(`${URL_}/rest/v1/${path}`, { headers: H(), cache: "no-store" });
  if (!r.ok) throw new Error(`supabase ${r.status}: ${await r.text()}`);
  return r.json();
}
export async function sbInsert(table, row) {
  const r = await fetch(`${URL_}/rest/v1/${table}`, { method: "POST", headers: { ...H(), Prefer: "return=minimal" }, body: JSON.stringify(row), cache: "no-store" });
  if (!r.ok && r.status !== 409) throw new Error(`supabase ${r.status}: ${await r.text()}`);
  return r.status !== 409;
}
export const okGroup = (id) => /^[a-z0-9-]{2,80}$/.test(String(id || ""));
