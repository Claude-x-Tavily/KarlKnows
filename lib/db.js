// Minimal Supabase REST helper (server-side only). No-op when env is missing.
const URL_ = process.env.SUPABASE_URL;
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
export const hasDb = () => !!(URL_ && KEY);

export async function dbInsert(table, row) {
  if (!hasDb()) return null;
  try {
    const r = await fetch(`${URL_}/rest/v1/${table}`, {
      method: "POST",
      headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, "Content-Type": "application/json", Prefer: "return=minimal" },
      body: JSON.stringify(row),
      cache: "no-store",
    });
    if (!r.ok) console.error("db insert", await r.text());
  } catch (e) { console.error(e); }
}

export async function dbRecent(table, limit = 8) {
  if (!hasDb()) return [];
  try {
    const r = await fetch(`${URL_}/rest/v1/${table}?select=*&order=created_at.desc&limit=${limit}`, {
      headers: { apikey: KEY, Authorization: `Bearer ${KEY}` },
      cache: "no-store",
    });
    return r.ok ? r.json() : [];
  } catch { return []; }
}
