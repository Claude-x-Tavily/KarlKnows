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

const KINDS = { home: "You", person: "Your people", help: "Help nearby", cam: "Live cams", checkin: "Check-ins", quake: "Quakes (7 days)" };
const esc = (t) => String(t || "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

export default function City3D({ status = "advisory", hotspots = [], layers = null, footer = null }) {
  const [hidden, setHidden] = useState({});
  const fitted = useRef(false);
  const el = useRef(null);
  const map = useRef(null);
  const markers = useRef([]);
  const flat = useRef(false); // read by the spin loop, which must pause in top-down view
  const [topDown, setTopDown] = useState(false);
  const [failed, setFailed] = useState(false);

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
      const dark = document.documentElement.dataset.theme === "dark";
      const m = new ml.Map({
        container: el.current,
        style: dark ? "https://tiles.openfreemap.org/styles/dark" : "https://tiles.openfreemap.org/styles/positron",
        center: [-122.401, 37.7915], zoom: small ? 13.4 : 14.2, pitch: flat.current ? 0 : 62, bearing: flat.current ? 0 : -20,
        attributionControl: { compact: true }, interactive: true, dragRotate: true,
        cooperativeGestures: small,
      });
      map.current = m;
      m.on("load", () => setReady(true));
      m.on("load", () => {
        const style = m.getStyle();
        style.layers.filter((l) => l.id === "building" || l.id.includes("building")).forEach((l) => { try { m.setLayoutProperty(l.id, "visibility", "none"); } catch {} });
        m.addLayer({
          id: "kk-3d", source: "openmaptiles", "source-layer": "building", type: "fill-extrusion", minzoom: 12,
          filter: ["!", ["has", "hide_3d"]], // skip outlines that overlap detailed buildings (caused flicker)
          paint: {
            "fill-extrusion-color": dark
              ? ["interpolate", ["linear"], ["coalesce", ["get", "render_height"], 0], 0, "#1C2A44", 40, "#25406A", 120, "#2DD4BF", 220, "#FF6B3D"]
              : ["interpolate", ["linear"], ["coalesce", ["get", "render_height"], 0], 0, "#E9E1D6", 40, "#C9BFB2", 120, "#5B9BD5", 220, "#14213D"],
            "fill-extrusion-height": ["coalesce", ["get", "render_height"], 6],
            "fill-extrusion-base": ["coalesce", ["get", "render_min_height"], 0],
            "fill-extrusion-opacity": 0.92,
          },
        });
        // A short turn to show the city, then stop (saves battery and keeps the map still).
        const until = Date.now() + 5000;
        const spin = () => { if (user || dead || Date.now() > until) return; if (!flat.current && !m.isEasing()) m.setBearing((m.getBearing() + 0.04) % 360); raf = requestAnimationFrame(spin); };
        if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) spin();
      });
      ["mousedown", "touchstart", "wheel"].forEach((ev) => m.on(ev, () => { user = true; }));
    }).catch(() => { if (!dead) setFailed(true); });
    return () => { dead = true; cancelAnimationFrame(raf); map.current?.remove(); map.current = null; };
  }, []);

  const [ready, setReady] = useState(false);
  useEffect(() => {
    const ml = window.maplibregl, m = map.current;
    if (!ml || !m) return;
    markers.current.forEach((x) => x.remove());
    if (!layers) {
      markers.current = hotspots.filter((h) => h.lat).map((h) => {
        const d = document.createElement("div");
        d.className = "hot"; d.style.setProperty("--c", SEV[h.sev] || SEV[status] || SEV.advisory); d.title = h.name || "";
        return new ml.Marker({ element: d }).setLngLat([h.lng, h.lat]).addTo(m);
      });
      return;
    }
    const shown = layers.filter((l) => l.lat && !hidden[l.kind]);
    markers.current = shown.map((l) => {
      const d = document.createElement("button");
      d.type = "button";
      d.className = `pin pin-${l.kind} tone-${l.tone || "none"}`;
      d.setAttribute("aria-label", `${KINDS[l.kind] || ""}: ${l.name}`);
      d.textContent = l.kind === "person" ? (l.name || "?").trim()[0].toUpperCase() : l.kind === "home" ? "" : l.kind === "help" ? "+" : l.kind === "quake" ? (l.mag ?? 0).toFixed(1) : "";
      const html = `<div class="pop"><b>${esc(l.name)}</b>${l.status ? `<span class="pill ${esc(String(l.status).toLowerCase())}">${esc(l.status)}</span>` : ""}${l.note ? `<p>${esc(l.note)}</p>` : ""}${l.img ? `<img src="${esc(l.img)}?t=${Date.now()}" alt="${esc(l.name)} live camera" />` : ""}</div>`;
      const pop = new ml.Popup({ offset: 16, closeButton: false, maxWidth: "260px" }).setHTML(html);
      d.addEventListener("click", () => { try { navigator.vibrate?.(8); } catch {} });
      return new ml.Marker({ element: d }).setLngLat([l.lng, l.lat]).setPopup(pop).addTo(m);
    });
    const mine = shown.filter((l) => l.kind === "home" || l.kind === "person");
    if (!fitted.current && mine.length) {
      fitted.current = true;
      const b = new ml.LngLatBounds(); mine.forEach((l) => b.extend([l.lng, l.lat]));
      m.fitBounds(b, { padding: 60, maxZoom: 14.5, pitch: flat.current ? 0 : 55, duration: 1600 });
    }
  }, [layers, hidden, ready, status]);

  return (
    <div className="city3d-box">
    <div className={"city3d sev-" + status + (topDown ? " flat" : "")}>
      <div ref={el} className="city3d-map" />
      {failed && <p className="city3d-msg" role="status">The map needs a connection. Your saved plan lists places to go.</p>}
      <div className="city3d-fog" aria-hidden="true"><i /><i /><i /></div>
      <div className="city3d-vignette" aria-hidden="true" />
      <button type="button" className="city3d-view" onClick={toggleView}>{topDown ? "3D view" : "Top-down view"}</button>
    </div>
      {layers && (
        <div className="city3d-legend" role="group" aria-label="Map layers">
          {Object.entries(KINDS).filter(([k]) => layers.some((l) => l.kind === k)).map(([k, label]) => (
            <button key={k} type="button" className={"chip chip-" + k + (hidden[k] ? " off" : "")} aria-pressed={!hidden[k]} onClick={() => setHidden({ ...hidden, [k]: !hidden[k] })}>
              <i />{label} <span>{layers.filter((l) => l.kind === k).length}</span>
            </button>
          ))}
        </div>
      )}
      {footer && <p className="city3d-note">{footer}</p>}
    </div>
  );
}
