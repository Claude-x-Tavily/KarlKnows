// Live earthquake and tide data from free government APIs (no keys).
// A failed source returns { error }, so the UI never mistakes "couldn't check" for "nothing happening".
const SF = { lat: 37.7749, lng: -122.4194 };
const TIDE_STATION = "9414290"; // NOAA CO-OPS: San Francisco

export const QUAKE_DAYS = 7;
export const QUAKE_RADIUS_KM = 100;
export const QUAKE_MIN_MAG = 1.5;

async function getJson(url) {
  const r = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(6000) });
  if (!r.ok) throw new Error(`${new URL(url).hostname} ${r.status}`);
  return r.json();
}

export async function getQuakes(now = Date.now()) {
  const start = new Date(now - QUAKE_DAYS * 86400000).toISOString();
  const j = await getJson(
    `https://earthquake.usgs.gov/fdsnws/event/1/query?format=geojson&latitude=${SF.lat}&longitude=${SF.lng}` +
    `&maxradiuskm=${QUAKE_RADIUS_KM}&minmagnitude=${QUAKE_MIN_MAG}&starttime=${start}&orderby=time`
  );
  if (!Array.isArray(j.features)) throw new Error("USGS: unexpected response");
  const all = j.features.map((f) => ({
    id: f.id,
    mag: f.properties.mag,
    place: f.properties.place,
    time: f.properties.time,
    url: f.properties.url,
    lng: f.geometry?.coordinates?.[0],
    lat: f.geometry?.coordinates?.[1],
    depthKm: f.geometry?.coordinates?.[2],
  }));
  return {
    count: all.length,
    latest: all.slice(0, 3),
    largest: all.reduce((a, b) => (!a || b.mag > a.mag ? b : a), null),
    points: all.slice(0, 30), // with coordinates, for the map layer
  };
}

export async function getTides(now = Date.now()) {
  const day = new Date(now).toISOString().slice(0, 10).replaceAll("-", "");
  // Ask for GMT: the server may not run in Pacific time.
  const j = await getJson(
    "https://api.tidesandcurrents.noaa.gov/api/prod/datagetter?product=predictions" +
    `&station=${TIDE_STATION}&datum=MLLW&interval=hilo&units=english&time_zone=gmt&format=json&begin_date=${day}&range=72`
  );
  // NOAA reports some errors as HTTP 200 with an { error } body.
  if (!Array.isArray(j.predictions)) throw new Error("NOAA: " + (j.error?.message || "unexpected response"));
  return {
    predictions: j.predictions.map((p) => ({
      time: Date.parse(p.t.replace(" ", "T") + "Z"),
      feet: Number(p.v),
      type: p.type === "H" ? "high" : "low",
    })),
  };
}

export async function getConditions() {
  const settle = (p) => p.catch((e) => {
    console.error("conditions", e.message);
    return { error: "Couldn't check right now. Try again in a few minutes." };
  });
  const [quakes, tides] = await Promise.all([settle(getQuakes()), settle(getTides())]);
  return { quakes, tides, fetchedAt: Date.now() };
}
