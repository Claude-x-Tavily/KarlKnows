// OpenStreetMap Nominatim geocoder, biased to San Francisco.
export async function geocode(q) {
  const url =
    "https://nominatim.openstreetmap.org/search?format=json&limit=1&viewbox=-122.52,37.83,-122.35,37.70&bounded=1&q=" +
    encodeURIComponent(q.includes("San Francisco") ? q : q + ", San Francisco, CA");
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": "KarlKnows-hackathon-demo/0.1" },
      cache: "no-store",
    });
    const j = await res.json();
    if (j[0]) return { lat: +j[0].lat, lng: +j[0].lon, label: j[0].display_name };
  } catch (e) {
    console.error(e);
  }
  return null;
}
