// The alert level is decided here, by rules, from official data only: NWS product types, USGS quakes and
// NOAA tides. The AI writes summary text about these hazards; it never adds one or changes the level.
// News never reaches this file. No imports, so node can test it on its own.
export const RANK = { "all-clear": 0, advisory: 1, warning: 2, emergency: 3 };
const NAME = ["all-clear", "advisory", "warning", "emergency"];
const SF = { lat: 37.7749, lng: -122.4194 };
const NWS_URL = "https://www.weather.gov/mtr/";
const km = (a, b) => {
  const r = Math.PI / 180, dLat = (b.lat - a.lat) * r, dLng = (b.lng - a.lng) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(h));
};

// ---------- National Weather Service ----------
// Warnings that always mean "act for your life now". Any other "... Warning" is an emergency only if NWS
// marks it Extreme.
const EMERGENCY_EVENTS = /^(tsunami warning|tornado warning|extreme wind warning|earthquake warning|evacuation immediate|civil danger warning|shelter in place warning|hazardous materials warning|radiological hazard warning|nuclear power plant warning)$/i;
// Official civil messages whose names don't say "Warning".
const WARNING_EVENTS = /^(civil emergency message|local area emergency)$/i;

// Level of one NWS alert. Watches, advisories and statements stay "advisory" whatever their severity field says.
export function nwsLevel({ event = "", severity = "", headline = "" }) {
  if (/(watch|advisory|statement|outlook)$/i.test(event)) return { level: "advisory", rule: `NWS ${event}` };
  if (EMERGENCY_EVENTS.test(event)) return { level: "emergency", rule: `NWS ${event}` };
  const warning = /warning$/i.test(event) || WARNING_EVENTS.test(event);
  if (warning && /\b(flash flood|tornado) emergency\b/i.test(headline)) return { level: "emergency", rule: `NWS ${event} (emergency)` };
  if (warning && severity === "Extreme") return { level: "emergency", rule: `NWS ${event}, rated Extreme` };
  if (warning) return { level: "warning", rule: `NWS ${event}` };
  return { level: "advisory", rule: `NWS ${event || "alert"}` };
}

const DEFAULT_ACTION = {
  advisory: "Stay alert and check weather.gov for updates.",
  warning: "Take action now to protect yourself. Follow official instructions.",
  emergency: "Act now to stay safe. Follow official instructions and call 911 if you are in danger.",
};

export function nwsHazards(list, now = Date.now()) {
  return (list || [])
    .filter((a) => a?.event && a.status !== "Test" && a.status !== "Exercise" && a.messageType !== "Cancel" && a.event !== "Test Message" && !(Date.parse(a.ends || a.expires) <= now))
    .map((a) => {
      const { level, rule } = nwsLevel(a);
      return { title: a.event, what: a.headline || a.event, action: DEFAULT_ACTION[level], severity: level, source: a.url || NWS_URL, rule };
    });
}

// ---------- quakes and tides ----------
export const KING_TIDE_FT = 6.5; // SF (station 9414290) MLLW; ~6.5+ ft is king-tide territory

export function conditionAlerts(cond, { floodRisk } = {}, now = Date.now()) {
  const out = [];
  const qs = (cond?.quakes?.points || [])
    .filter((q) => q.lat && now - q.time < 24 * 3600e3)
    .sort((a, b) => b.mag - a.mag);
  for (const q of qs) {
    const d = km(SF, q);
    let level = null, rule = null;
    if (q.mag >= 5 && d <= 60) [level, rule] = ["emergency", "Quake M5+ within 60 km"];
    else if (q.mag >= 4 && d <= 100) [level, rule] = ["warning", "Quake M4+ within 100 km"];
    else if (q.mag >= 3 && d <= 50) [level, rule] = ["advisory", "Quake M3+ within 50 km"];
    // A swarm lists only its three largest.
    if (level && out.length < 3) out.push({
      title: `M${q.mag.toFixed(1)} earthquake ${Math.round(d)} km from SF`,
      severity: level,
      what: `${q.place}, ${new Date(q.time).toLocaleTimeString("en-US", { timeZone: "America/Los_Angeles", hour: "numeric", minute: "2-digit" })} PT (USGS).`,
      action: level === "advisory" ? "Check for damage and gas smells. Expect possible aftershocks." : "Drop, cover, hold on during aftershocks. Check gas, water and your people. Stay out of damaged buildings.",
      source: q.url,
      rule: `${rule} in the last 24 hours`,
    });
  }
  const tide = (cond?.tides?.predictions || []).filter((p) => p.type === "high" && p.time > now && p.time - now < 24 * 3600e3).sort((a, b) => b.feet - a.feet)[0];
  if (tide && tide.feet >= KING_TIDE_FT) {
    const rainy = floodRisk === "moderate" || floodRisk === "high";
    out.push({
      title: `King tide: ${tide.feet.toFixed(1)} ft high tide`,
      severity: rainy ? "warning" : "advisory",
      what: `NOAA predicts ${tide.feet.toFixed(1)} ft at ${new Date(tide.time).toLocaleString("en-US", { timeZone: "America/Los_Angeles", weekday: "short", hour: "numeric", minute: "2-digit" })} PT${rainy ? ", during an active flood alert" : ""}.`,
      action: "Avoid the Embarcadero, Mission Creek and low shoreline streets near high tide. Move cars from low spots.",
      source: "https://tidesandcurrents.noaa.gov/stationhome.html?id=9414290",
      rule: `Tide of ${KING_TIDE_FT} ft or higher within 24 hours`,
    });
  }
  return out;
}

// nws: array of alerts, or null when NWS couldn't be checked (never the same as an empty list).
// cond: result of getConditions(), or null.
export function assess({ nws, cond } = {}, now = Date.now()) {
  const official = nwsHazards(nws || [], now);
  const flooding = (nws || []).some((a) => /flood/i.test(a.event || ""));
  const hazards = [...official, ...conditionAlerts(cond, { floodRisk: flooding ? "moderate" : "low" }, now)]
    .sort((a, b) => RANK[b.severity] - RANK[a.severity]);
  let rank = hazards.length ? RANK[hazards[0].severity] : 0;
  let statusReason = hazards[0]?.rule;
  const missing = [!cond || cond.quakes?.error ? "quake" : null, !cond || cond.tides?.error ? "tide" : null].filter(Boolean);
  if (!nws) {
    // Without NWS there is no all-clear.
    if (rank < RANK.advisory) { rank = RANK.advisory; statusReason = "NWS alerts couldn't be checked"; }
    else statusReason += "; NWS alerts couldn't be checked";
  } else if (!hazards.length) {
    statusReason = missing.length
      ? `No NWS alerts; ${missing.join(" and ")} data couldn't be checked`
      : "No NWS alerts, and no quake or tide over Karl's limits";
  }
  return { status: NAME[rank], statusReason, hazards: hazards.map(({ rule, ...h }) => h), missing };
}
