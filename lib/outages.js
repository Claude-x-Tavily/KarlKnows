import { tavilyExtract } from "@/lib/tavily";

// No official outage API exists, so we read two public pages with Tavily extract (advanced = handles JS-heavy pages).
// Parsers are pure functions so they can be tested on saved text.
const num = (s) => (s == null ? null : Number(String(s).replace(/,/g, "")));

export function parsePge(t = "") {
  const m = t.match(/As of ([^\n]+?)\s+([\d.]+)%\s+with power\s+([\d,]+)\s+current outages\s+([\d,]+)\s+customers affected/i);
  return m && { asOf: m[1].trim(), pctWithPower: Number(m[2]), outages: num(m[3]), customers: num(m[4]) };
}

export function parsePoUs(t = "", place) {
  t = t.replace(/\*/g, ""); // pages come back as markdown with **bold** numbers
  const m = t.match(/Right now, ([\d,]+) homes and businesses are without power/i) || t.match(/estimated ([\d,]+) customers are without power/i);
  const u = t.match(/(?:last updated|updated):?\s*(\d+\s*[mh]\s*ago)/i);
  return m && { place, customersOut: num(m[1]), updated: u?.[1] ?? null };
}

export const SOURCES = {
  pge: "https://pgealerts.alerts.pge.com/outagecenter",
  county: "https://poweroutage.us/area/county/2939",
  city: "https://poweroutage.us/area/city/san-francisco-ca",
};

export async function getOutages() {
  const e = await tavilyExtract(Object.values(SOURCES), { extract_depth: "advanced" });
  const t = Object.fromEntries((e.results || []).map((r) => [r.url, r.raw_content]));
  const pge = parsePge(t[SOURCES.pge]);
  // San Francisco city and county are the same area, but PowerOutage.us's two pages can disagree.
  // Publish one San Francisco figure: the county page, or the city page if that can't be read.
  const county = parsePoUs(t[SOURCES.county], "San Francisco");
  const sf = county || parsePoUs(t[SOURCES.city], "San Francisco");
  const local = sf && { ...sf, scope: "San Francisco only", source: "PowerOutage.us", url: county ? SOURCES.county : SOURCES.city };
  return {
    sf: local,
    county: local, // the field existing screens read
    city: null,
    pge: pge && { ...pge, scope: "PG&E's whole service area, not just San Francisco", source: "PG&E", url: SOURCES.pge },
    sources: SOURCES,
    fetchedAt: Date.now(),
  };
}
