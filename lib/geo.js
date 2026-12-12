// Geocoding: SF neighborhood centroids, then US Census geocoder (street addresses), then OSM Nominatim.
const HOODS = {
  "mission": [37.7599, -122.4148], "marina": [37.8037, -122.4368], "sunset": [37.7531, -122.4950], "outer sunset": [37.7550, -122.5010],
  "inner sunset": [37.7602, -122.4680], "richmond": [37.7800, -122.4830], "tenderloin": [37.7847, -122.4141], "soma": [37.7785, -122.4056],
  "south of market": [37.7785, -122.4056], "chinatown": [37.7941, -122.4078], "north beach": [37.8061, -122.4103], "nob hill": [37.7930, -122.4161],
  "haight": [37.7692, -122.4481], "haight-ashbury": [37.7692, -122.4481], "castro": [37.7609, -122.4350], "noe valley": [37.7502, -122.4337],
  "bernal heights": [37.7389, -122.4152], "bayview": [37.7298, -122.3892], "hunters point": [37.7270, -122.3710], "excelsior": [37.7245, -122.4250],
  "potrero hill": [37.7605, -122.4009], "dogpatch": [37.7577, -122.3880], "financial district": [37.7946, -122.3999], "pacific heights": [37.7925, -122.4382],
  "western addition": [37.7808, -122.4330], "fillmore": [37.7840, -122.4330], "presidio": [37.7989, -122.4662], "treasure island": [37.8235, -122.3706],
  "visitacion valley": [37.7134, -122.4064], "glen park": [37.7337, -122.4338], "twin peaks": [37.7544, -122.4477], "mission bay": [37.7706, -122.3915],
  "japantown": [37.7854, -122.4294], "lower haight": [37.7717, -122.4310], "hayes valley": [37.7759, -122.4245], "embarcadero": [37.7955, -122.3937],
  "san francisco": [37.7749, -122.4194],
};

const UA = { "User-Agent": "KarlKnows-hackathon-demo/0.1 (build day)" };

export async function geocode(q) {
  if (!q) return null;
  const key = q.toLowerCase().replace(/ district|, san francisco.*$|, sf$/g, "").trim();
  if (HOODS[key]) return { lat: HOODS[key][0], lng: HOODS[key][1], label: q };
  for (const k of Object.keys(HOODS)) if (key === k || key.startsWith(k + " ")) return { lat: HOODS[k][0], lng: HOODS[k][1], label: q };

  const full = /san francisco|, ca/i.test(q) ? q : q + ", San Francisco, CA";
  try {
    const r = await fetch(
      "https://geocoding.geo.census.gov/geocoder/locations/onelineaddress?benchmark=Public_AR_Current&format=json&address=" + encodeURIComponent(full),
      { cache: "no-store", headers: UA, signal: AbortSignal.timeout(6000) }
    );
    const j = await r.json();
    const m = j?.result?.addressMatches?.[0];
    if (m) return { lat: m.coordinates.y, lng: m.coordinates.x, label: m.matchedAddress };
  } catch (e) { console.error("census", e.message); }
  try {
    const r = await fetch(
      "https://nominatim.openstreetmap.org/search?format=json&limit=1&viewbox=-122.52,37.83,-122.35,37.70&bounded=1&q=" + encodeURIComponent(full),
      { headers: UA, cache: "no-store", signal: AbortSignal.timeout(5000) }
    );
    const j = await r.json();
    if (j[0]) return { lat: +j[0].lat, lng: +j[0].lon, label: j[0].display_name };
  } catch (e) { console.error("nominatim", e.message); }
  for (const k of Object.keys(HOODS)) if (key.includes(k)) return { lat: HOODS[k][0], lng: HOODS[k][1], label: q };
  return null;
}

export const inSF = (lat, lng) => lat > 37.70 && lat < 37.84 && lng > -122.52 && lng < -122.35;

// Neighborhood names that start with / contain the query, for instant suggestions.
export function hoodMatches(q) {
  const s = q.toLowerCase().trim();
  if (!s) return [];
  return Object.keys(HOODS)
    .filter((k) => k !== "san francisco" && (k.startsWith(s) || k.includes(s)))
    .slice(0, 3)
    .map((k) => ({ label: k.replace(/\b\w/g, (c) => c.toUpperCase()), lat: HOODS[k][0], lng: HOODS[k][1], kind: "neighborhood" }));
}

// Typeahead: SF neighborhoods first, then Photon (prefix-friendly OSM search) bounded to SF,
// falling back to Nominatim when Photon has nothing.
export async function suggest(q) {
  const out = hoodMatches(q);
  const add = (label, lat, lng) => {
    if (inSF(lat, lng) && !out.some((o) => o.label.toLowerCase() === label.toLowerCase())) out.push({ label, lat, lng, kind: "address" });
  };
  const fmt = (num, road, hood, fallback) => {
    const street = [num, road].filter(Boolean).join(" ");
    return street ? `${street}, ${hood || "San Francisco"}` : fallback;
  };
  try {
    const r = await fetch(
      "https://photon.komoot.io/api/?limit=6&lat=37.77&lon=-122.43&bbox=-122.52,37.70,-122.35,37.84&q=" + encodeURIComponent(q),
      { headers: UA, signal: AbortSignal.timeout(4000) }
    );
    for (const f of (await r.json()).features || []) {
      const x = f.properties || {};
      const [lng, lat] = f.geometry.coordinates;
      add(fmt(x.housenumber, x.street, x.district || x.locality, x.name ? `${x.name}${x.street ? ", " + x.street : ""}` : null) || x.name, lat, lng);
    }
  } catch (e) { console.error("photon", e.message); }
  if (out.length < 2) {
    try {
      const r = await fetch(
        "https://nominatim.openstreetmap.org/search?format=json&limit=5&addressdetails=1&viewbox=-122.52,37.83,-122.35,37.70&bounded=1&q=" + encodeURIComponent(q + ", San Francisco"),
        { headers: UA, signal: AbortSignal.timeout(4000) }
      );
      for (const x of await r.json()) {
        const a = x.address || {};
        add(fmt(a.house_number, a.road, a.suburb || a.neighbourhood, x.display_name.split(",").slice(0, 2).join(",").trim()), +x.lat, +x.lon);
      }
    } catch (e) { console.error("suggest", e.message); }
  }
  return out.slice(0, 6);
}

// Live location -> a readable SF address (null if outside SF).
export async function reverse(lat, lng) {
  if (!inSF(lat, lng)) return null;
  try {
    const r = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=json&zoom=18&addressdetails=1&lat=${lat}&lon=${lng}`,
      { headers: UA, signal: AbortSignal.timeout(5000) }
    );
    const a = (await r.json()).address || {};
    const street = [String(a.house_number || "").split(";")[0], a.road].filter(Boolean).join(" ");
    const hood = a.suburb || a.neighbourhood || "";
    const label = [street, hood].filter(Boolean).join(", ");
    return { label: label ? label + ", San Francisco" : "Near your location, San Francisco", lat, lng };
  } catch (e) {
    console.error("reverse", e.message);
    return { label: "Near your location, San Francisco", lat, lng };
  }
}
