"use client";
// Builds the live map's layers from what Karl already knows: you, your people, live cams,
// places from your plan, and community check-ins (window event "kk:checkins" or prop).
import { useEffect, useMemo, useState } from "react";
import { CAMS } from "@/lib/cams";
import { api } from "@/lib/client";

const cache = {};
async function geo(q) {
  if (!q) return null;
  if (cache[q]) return cache[q];
  try { const s = sessionStorage.getItem("kk-geo:" + q); if (s) return (cache[q] = JSON.parse(s)); } catch {}
  try { const j = await api("/api/geo", { q, exact: 1 }); if (j.lat) { cache[q] = j; try { sessionStorage.setItem("kk-geo:" + q, JSON.stringify(j)); } catch {} return j; } } catch {}
  return null;
}
const readPeople = () => { try { return JSON.parse(localStorage.getItem("karl-people") || "[]"); } catch { return []; } };
const readMe = () => { try { return JSON.parse(localStorage.getItem("kk-geo") || "null"); } catch { return null; } };
const STATUS = { safe: "ok", ok: "ok", "all-clear": "ok", low: "ok", watch: "warn", medium: "warn", advisory: "warn", warning: "bad", high: "bad", emergency: "bad", danger: "bad" };

const NONE = [];
export function useLiveLayers({ profile, points = NONE, checkins = NONE }) {
  const [people, setPeople] = useState([]);
  const [home, setHome] = useState(null);
  const [outages, setOutages] = useState(null);
  const [extra, setExtra] = useState([]);

  useEffect(() => {
    let dead = false;
    (async () => {
      const me = readMe();
      const h = me || (await geo(profile.address || profile.neighborhood));
      if (!dead) setHome(h ? { ...h, name: profile.name ? `${profile.name.replace(/ \(demo\)/, "")}'s home` : "You", kind: "home" } : null);
    })();
    return () => { dead = true; };
  }, [profile.address, profile.neighborhood, profile.name]);

  useEffect(() => {
    let dead = false;
    const load = async () => {
      const ps = readPeople();
      const out = await Promise.all(ps.map(async (p) => {
        const g = p.last?.home || (await geo(p.address));
        if (!g) return null;
        const st = String(p.last?.status || "").toLowerCase();
        return { lat: g.lat, lng: g.lng, kind: "person", name: p.name, note: p.last?.summary || p.needs || p.address, tone: STATUS[st] || (p.last ? "ok" : "idle"), status: p.last?.status };
      }));
      if (!dead) { const next = out.filter(Boolean); setPeople((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next)); }
    };
    load();
    const on = () => load();
    window.addEventListener("storage", on); window.addEventListener("kk:people", on);
    const t = setInterval(load, 15000);
    return () => { dead = true; window.removeEventListener("storage", on); window.removeEventListener("kk:people", on); clearInterval(t); };
  }, []);

  const [quakes, setQuakes] = useState([]);
  useEffect(() => { fetch("/api/conditions").then((r) => r.json()).then((c) => setQuakes(c?.quakes?.points || [])).catch(() => {}); }, []);
  useEffect(() => { fetch("/api/outages").then((r) => r.json()).then(setOutages).catch(() => {}); }, []);
  useEffect(() => { const on = (e) => setExtra(e.detail || []); window.addEventListener("kk:checkins", on); return () => window.removeEventListener("kk:checkins", on); }, []);

  const layers = useMemo(() => [
    ...(home ? [home] : []),
    ...people,
    ...quakes.filter((q) => q.lat).map((q) => ({ lat: q.lat, lng: q.lng, kind: "quake", name: `M${q.mag.toFixed(1)} · ${q.place}`, mag: q.mag, note: new Date(q.time).toLocaleString() + " · USGS", tone: q.mag >= 4 ? "bad" : q.mag >= 3 ? "warn" : "ok" })),
    ...CAMS.map((c) => ({ lat: c.lat, lng: c.lng, kind: "cam", name: c.name, img: c.img, note: "Live Caltrans camera" })),
    ...points.filter((p) => p.lat && p.type !== "home" && p.type !== "alert").map((p) => ({ lat: p.lat, lng: p.lng, kind: "help", name: p.name, note: [p.type, p.note].filter(Boolean).join(" · ") })),
    ...[...checkins, ...extra].filter((c) => c.lat).map((c) => ({ lat: c.lat, lng: c.lng, kind: "checkin", name: c.name || "Neighbor check-in", note: c.note || c.status, tone: STATUS[String(c.status || "").toLowerCase()] || "ok" })),
  ], [home, people, points, checkins, extra, quakes]);
  // One power figure, with its scope and source.
  const sf = outages?.sf || outages?.county;
  const outText = sf?.customersOut != null ? `${sf.customersOut.toLocaleString()} customers without power in San Francisco (${sf.source || "PowerOutage.us"})` : null;
  return { layers, outText };
}
