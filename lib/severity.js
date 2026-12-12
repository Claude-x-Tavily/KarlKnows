// Severity rules that raise Karl's alert level from live USGS quakes and NOAA tides.
// Rules only ever raise the level, never lower what NWS/news already say.
const RANK = { "all-clear": 0, advisory: 1, warning: 2, emergency: 3 };
const NAME = ["all-clear", "advisory", "warning", "emergency"];
const SF = { lat: 37.7749, lng: -122.4194 };
const km = (a, b) => {
  const r = Math.PI / 180, dLat = (b.lat - a.lat) * r, dLng = (b.lng - a.lng) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(h));
};
export const KING_TIDE_FT = 6.5; // SF (station 9414290) MLLW; ~6.5+ ft is king-tide territory

export function conditionAlerts(cond, { floodRisk } = {}, now = Date.now()) {
  const out = [];
  const qs = (cond?.quakes?.points || []).filter((q) => q.lat && now - q.time < 24 * 3600e3);
  for (const q of qs) {
    const d = km(SF, q);
    let sev = null;
    if (q.mag >= 5 && d <= 60) sev = "emergency";
    else if (q.mag >= 4 && d <= 100) sev = "warning";
    else if (q.mag >= 3 && d <= 50) sev = "advisory";
    if (sev) out.push({
      title: `M${q.mag.toFixed(1)} earthquake ${Math.round(d)} km from SF`,
      severity: sev,
      what: `${q.place}, ${new Date(q.time).toLocaleTimeString("en-US", { timeZone: "America/Los_Angeles", hour: "numeric", minute: "2-digit" })} PT (USGS).`,
      action: sev === "advisory" ? "Check for damage and gas smells. Expect possible aftershocks." : "Drop, cover, hold on during aftershocks. Check gas, water and your people. Stay out of damaged buildings.",
      source: q.url,
      rule: "quake",
    });
  }
  const tide = (cond?.tides?.predictions || []).filter((p) => p.type === "high" && p.time > now && p.time - now < 24 * 3600e3).sort((a, b) => b.feet - a.feet)[0];
  if (tide && tide.feet >= KING_TIDE_FT) {
    const rainy = floodRisk === "moderate" || floodRisk === "high";
    out.push({
      title: `King tide: ${tide.feet.toFixed(1)} ft high tide`,
      severity: rainy ? "warning" : "advisory",
      what: `NOAA predicts ${tide.feet.toFixed(1)} ft at ${new Date(tide.time).toLocaleString("en-US", { timeZone: "America/Los_Angeles", weekday: "short", hour: "numeric", minute: "2-digit" })} PT${rainy ? ", during an active flood watch" : ""}.`,
      action: "Avoid the Embarcadero, Mission Creek and low shoreline streets near high tide; move cars from low spots.",
      source: "https://tidesandcurrents.noaa.gov/stationhome.html?id=9414290",
      rule: "tide",
    });
  }
  return out;
}

export function escalate(base, cond, opts) {
  const extra = conditionAlerts(cond, opts);
  if (!extra.length) return base;
  const top = extra.reduce((m, a) => Math.max(m, RANK[a.severity] || 0), 0);
  const cur = RANK[base.status] ?? 0;
  const status = NAME[Math.max(cur, top)];
  return {
    ...base,
    status,
    headline: top > cur ? `${extra[0].title}. ${base.headline || ""}`.trim() : base.headline,
    alerts: [...extra, ...(base.alerts || [])],
    escalatedBy: extra.map((a) => a.rule),
  };
}
