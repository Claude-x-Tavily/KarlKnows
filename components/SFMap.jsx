"use client";
import { useEffect, useRef } from "react";

function loadLeaflet() {
  if (window.L) return Promise.resolve(window.L);
  return new Promise((res) => {
    const s = document.createElement("script");
    s.src = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js";
    s.onload = () => res(window.L);
    document.body.appendChild(s);
  });
}

const COLORS = { home: "#ff8a3d", shelter: "#2fbf71", cooling: "#4da3ff", hospital: "#ff4d5e", info: "#c58bff", alert: "#f5c542" };

export default function SFMap({ points = [] }) {
  const el = useRef(null);
  const map = useRef(null);
  const layer = useRef(null);
  useEffect(() => {
    let dead = false;
    loadLeaflet().then((L) => {
      if (dead || !el.current) return;
      if (!map.current) {
        map.current = L.map(el.current).setView([37.7649, -122.4394], 12);
        L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}", {
          attribution: "Tiles © Esri", maxZoom: 16,
        }).addTo(map.current);
        layer.current = L.layerGroup().addTo(map.current);
      }
      layer.current.clearLayers();
      const pts = points.filter((p) => p && p.lat);
      pts.forEach((p) => {
        L.circleMarker([p.lat, p.lng], {
          radius: p.type === "home" ? 11 : 8,
          color: "#fff",
          weight: 2,
          fillColor: COLORS[p.type] || "#999",
          fillOpacity: 0.95,
        })
          .bindPopup(`<b>${p.name || ""}</b><br/>${p.type}${p.note ? "<br/>" + p.note : ""}`)
          .addTo(layer.current);
      });
      if (pts.length > 1) map.current.fitBounds(pts.map((p) => [p.lat, p.lng]), { padding: [30, 30], maxZoom: 15 });
      else if (pts.length === 1) map.current.setView([pts[0].lat, pts[0].lng], 14);
    });
    return () => { dead = true; };
  }, [points]);
  return (
    <div>
      <div ref={el} className="map" />
      <div className="row src" style={{ marginTop: 6 }}>
        {Object.entries(COLORS).map(([k, c]) => (
          <span key={k}><span style={{ display: "inline-block", width: 10, height: 10, borderRadius: 5, background: c, marginRight: 4 }} />{k}</span>
        ))}
      </div>
    </div>
  );
}
