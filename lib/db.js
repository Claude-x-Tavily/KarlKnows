// Minimal Supabase REST helper (server-side only). No-op when env is missing.
const URL_ = process.env.SUPABASE_URL;
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
export const hasDb = () => !!(URL_ && KEY);

// Strip contact details and street addresses from anything other people may see.
const STREET = "street|st|avenue|ave|av|boulevard|blvd|road|rd|drive|dr|lane|ln|court|ct|place|pl|way|terrace|ter|circle|cir|alley|highway|hwy";
const WORD = "(?!(?:on|at|in|of|near|and|or|is|are|was|were|to|from|by|off)\\b)[\\p{L}\\p{N}'’.-]+";
const UNIT = "(?:,?\\s*(?:(?:apartment|apt|unit|suite|ste)\\b\\.?|#)\\s*[\\p{L}\\p{N}-]+)?";
const REDACT = [
  [/[\p{L}\p{N}._%+-]+\s?@\s?[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)+/gu, "[email]"],
  [/(?<![\p{L}\p{N}])(?:\+?1[\s.-]*)?(?:\(\d{3}\)|\d{3})[\s.-]*\d{3}[\s.-]*\d{4}(?!\d)/gu, "[phone number]"],
  [/\+\d[\d\s().-]{7,}\d/g, "[phone number]"],
  [/(?<![\d-])\d{3}[.-]\d{4}(?![\d-])/g, "[phone number]"],
  [new RegExp(`(?<![\\p{L}\\p{N}])\\d{1,5}[a-z]?\\s+(?:(?:${WORD}\\s+){1,3}?(?:${STREET})(?![\\p{L}\\p{N}])\\.?|(?:broadway|(?:the\\s+)?embarcadero)(?![\\p{L}]))${UNIT}`, "giu"), "[address]"],
];
export const redact = (s) => (typeof s === "string" ? REDACT.reduce((t, [re, to]) => t.replace(re, to), s) : s);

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
