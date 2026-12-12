// Air quality and heat for San Francisco from free keyless APIs, plus official NWS advisories.
// Open-Meteo values are model estimates for a grid cell, not a monitor on anyone's block.
// No imports, so the card can share the helpers and node can test this file on its own.
const LAT = 37.7749, LNG = -122.4194;
export const TZ = "America/Los_Angeles";

export const SOURCES = {
  air: `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${LAT}&longitude=${LNG}&current=us_aqi,pm2_5&timezone=America%2FLos_Angeles&timeformat=unixtime`,
  heat: `https://api.open-meteo.com/v1/forecast?latitude=${LAT}&longitude=${LNG}&current=apparent_temperature&daily=apparent_temperature_max&temperature_unit=fahrenheit&forecast_days=3&timezone=America%2FLos_Angeles&timeformat=unixtime`,
  advisories: `https://api.weather.gov/alerts/active?point=${LAT},${LNG}`,
};

// How old a reading may be before we stop presenting it as current.
export const MAX_AGE = { air: 3 * 3600e3, heat: 2 * 3600e3, advisories: 30 * 60e3 };
export const isFresh = (time, maxAge, now = Date.now()) => Number.isFinite(time) && now - time <= maxAge;
export const dayKey = (t) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(t);

// US AQI standard categories.
const AQI = [
  [50, "Good", "confirmed", "Fine for usual outdoor activity."],
  [100, "Moderate", "medium", "Unusually sensitive people: consider easing up on long or hard outdoor activity."],
  [150, "Unhealthy for Sensitive Groups", "warning", "Kids, older adults, and people with heart or lung disease: cut back on long or hard outdoor activity."],
  [200, "Unhealthy", "high", "Everyone: cut back on long or hard outdoor activity. Sensitive groups: stay indoors."],
  [300, "Very Unhealthy", "high", "Avoid outdoor exertion. Keep windows closed and filter indoor air if you can."],
  [Infinity, "Hazardous", "high", "Stay indoors with windows closed. Wear an N95 if you must go out."],
];
export function aqiCategory(aqi) {
  if (!Number.isFinite(aqi) || aqi < 0) return null;
  const [, label, pill, advice] = AQI.find(([max]) => Math.round(aqi) <= max);
  return { label, pill, advice };
}

export function heatAdvice(f) {
  if (!Number.isFinite(f)) return null;
  if (f >= 90) return { pill: "high", label: "Hot", advice: "Stay somewhere cool, drink water, and check on neighbors without air conditioning." };
  if (f >= 80) return { pill: "warning", label: "Warm for SF", advice: "Many SF homes lack air conditioning. Drink water and check on older neighbors." };
  return { pill: "info", label: "Under 80°F", advice: "The model's feels-like highs stay under 80°F. Indoor rooms can still run warmer." };
}

async function getJson(url, headers) {
  const r = await fetch(url, { headers, cache: "no-store", signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error("HTTP " + r.status);
  try { return await r.json(); } catch { throw new Error("unreadable response"); }
}

export async function getAirQuality(now = Date.now()) {
  const c = (await getJson(SOURCES.air))?.current;
  if (!Number.isFinite(c?.us_aqi) || c.us_aqi < 0 || !Number.isFinite(c?.time)) throw new Error("response had no AQI reading");
  const time = c.time * 1000;
  if (!isFresh(time, MAX_AGE.air, now)) throw new Error("reading is out of date");
  return { aqi: Math.round(c.us_aqi), pm25: Number.isFinite(c.pm2_5) ? c.pm2_5 : null, time };
}

export async function getHeat(now = Date.now()) {
  const j = await getJson(SOURCES.heat);
  const c = j?.current, d = j?.daily;
  if (!Number.isFinite(c?.apparent_temperature) || !Number.isFinite(c?.time)) throw new Error("response had no current temperature");
  const time = c.time * 1000;
  if (!isFresh(time, MAX_AGE.heat, now)) throw new Error("reading is out of date");
  const days = [0, 1, 2].map((i) => ({ time: d?.time?.[i] * 1000, max: d?.apparent_temperature_max?.[i] }));
  if (!days.every((x) => Number.isFinite(x.time) && Number.isFinite(x.max))) throw new Error("forecast was incomplete");
  if (dayKey(days[0].time) !== dayKey(now)) throw new Error("forecast is out of date");
  return { now: c.apparent_temperature, time, days };
}

export async function getAdvisories(now = Date.now()) {
  // NWS asks every client to identify itself.
  const j = await getJson(SOURCES.advisories, { "User-Agent": "KarlKnows-hackathon-demo/0.1", Accept: "application/geo+json" });
  if (!Array.isArray(j?.features)) throw new Error("response had no alert list");
  const items = j.features
    .map((f) => f?.properties)
    .filter((p) => {
      if (!p?.event) throw new Error("an alert could not be read");
      const end = Date.parse(p.ends || p.expires);
      return /heat|smoke|air quality|air stagnation/i.test(p.event) && p.status !== "Test" && p.messageType !== "Cancel" && !(end <= now);
    })
    .map((p) => ({ event: p.event, headline: p.headline || p.event, ends: Date.parse(p.ends || p.expires) || null }));
  return { items, time: now };
}

// Each source fails on its own: a failed one is { error }, never an empty or default value.
export async function getAir() {
  const run = (name, fn) => fn().catch((e) => {
    console.error("air:", name, e);
    const why = String(e?.message || "");
    // Shown to people: keep it plain; the real cause is in the log.
    return { error: why.includes("out of date") ? why : "the source didn't respond" };
  });
  const [air, heat, advisories] = await Promise.all([run("air", getAirQuality), run("heat", getHeat), run("advisories", getAdvisories)]);
  return { air, heat, advisories, fetchedAt: Date.now() };
}
