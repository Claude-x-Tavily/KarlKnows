"use client";
// 3D San Francisco hero: MapLibre + OpenFreeMap (no key) with extruded buildings,
// a slow orbiting camera, rolling fog overlay and pulsing severity hotspots.
import { useEffect, useRef, useState } from "react";

const CSS = "https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.css";
const JS = "https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.js";
function loadML() {
  if (window.maplibregl) return Promise.resolve(window.maplibregl);
  if (!document.querySelector(`link[href="${CSS}"]`)) { const l = document.createElement("link"); l.rel = "stylesheet"; l.href = CSS; document.head.appendChild(l); }
  return new Promise((res, rej) => { const s = document.createElement("script"); s.src = JS; s.onload = () => res(window.maplibregl); s.onerror = rej; document.body.appendChild(s); });
}

const SEV = { emergency: "#C2361B", warning: "#A86A12", advisory: "#C2361B", "all-clear": "#2D7A57" };

export default function City3D({ status = "advisory", hotspots = [] }) {
  const el = useRef(null);
  const map = useRef(null);
  const markers = useRef([]);
  const flat = useRef(false); // read by the spin loop, which must pause in top-down view
  const [topDown, setTopDown] = useState(false);

  const toggleView = () => {
    const next = !topDown;
    flat.current = next;
    setTopDown(next);
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    map.current?.easeTo({ pitch: next ? 0 : 62, bearing: next ? 0 : -20, duration: calm ? 0 : 900 });
  };

  useEffect(() => {
    let dead = false, raf = 0, user = false;
    loadML().then((ml) => {
      if (dead || !el.current) return;
      const small = window.innerWidth < 640;
      const m = new ml.Map({
        container: el.current,
        style: "https://tiles.openfreemap.org/styles/positron",
        center: [-122.401, 37.7915], zoom: small ? 13.4 : 14.2, pitch: flat.current ? 0 : 62, bearing: flat.current ? 0 : -20,
        attributionControl: { compact: true }, interactive: true, dragRotate: true,
        cooperativeGestures: small,
      });
      map.current = m;
      m.on("load", () => {
        const style = m.getStyle();
        style.layers.filter((l) => l.id === "building" || l.id.includes("building")).forEach((l) => { try { m.setLayoutProperty(l.id, "visibility", "none"); } catch {} });
        m.addLayer({
          id: "kk-3d", source: "openmaptiles", "source-layer": "building", type: "fill-extrusion", minzoom: 12,
          filter: ["!", ["has", "hide_3d"]], // skip outlines that overlap detailed buildings (caused flicker)
          paint: {
            "fill-extrusion-color": ["interpolate", ["linear"], ["coalesce", ["get", "render_height"], 0], 0, "#C9D1D0", 40, "#8FA3AA", 120, "#3E5A68", 220, "#0F2430"],
            "fill-extrusion-height": ["coalesce", ["get", "render_height"], 6],
            "fill-extrusion-base": ["coalesce", ["get", "render_min_height"], 0],
            "fill-extrusion-opacity": 0.92,
          },
        });
        const spin = () => { if (!user && !dead && !flat.current && !m.isEasing()) m.setBearing((m.getBearing() + 0.04) % 360); raf = requestAnimationFrame(spin); };
        if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) spin();
      });
      ["mousedown", "touchstart", "wheel"].forEach((ev) => m.on(ev, () => { user = true; }));
    }).catch(() => {});
    return () => { dead = true; cancelAnimationFrame(raf); map.current?.remove(); map.current = null; };
  }, []);

  useEffect(() => {
    const ml = window.maplibregl, m = map.current;
    if (!ml || !m) return;
    markers.current.forEach((x) => x.remove());
    markers.current = hotspots.filter((h) => h.lat).map((h) => {
      const d = document.createElement("div");
      d.className = "hot"; d.style.setProperty("--c", SEV[h.sev] || SEV[status] || SEV.advisory); d.title = h.name || "";
      return new ml.Marker({ element: d }).setLngLat([h.lng, h.lat]).addTo(m);
    });
  });

  return (
    <div className={"city3d sev-" + status + (topDown ? " flat" : "")}>
      <div ref={el} className="city3d-map" />
      <div className="city3d-fog" aria-hidden="true"><i /><i /><i /></div>
      <div className="city3d-vignette" aria-hidden="true" />
      <button type="button" className="city3d-view" onClick={toggleView}>{topDown ? "3D view" : "Top-down view"}</button>
    </div>
  );
}
