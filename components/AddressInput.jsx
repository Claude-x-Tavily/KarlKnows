"use client";
import { useEffect, useRef, useState } from "react";

// Address box with typeahead and a "use my location" button.
// onPick(label) fires when the user chooses a suggestion or location resolves.
const GEO_KEY = "kk-geo"; // shared with Onboarding so the browser only asks once
const saveGeo = (lat, lng) => { try { localStorage.setItem(GEO_KEY, JSON.stringify({ lat, lng, at: Date.now() })); } catch {} };

export default function AddressInput({ value, onChange, onPick, onEnter, placeholder, useSaved = false }) {
  const [items, setItems] = useState([]);
  const [open, setOpen] = useState(false);
  const [msg, setMsg] = useState("");
  const [locating, setLocating] = useState(false);
  const skip = useRef(false);

  useEffect(() => {
    if (skip.current) { skip.current = false; return; }
    if (value.trim().length < 2) { setItems([]); return; }
    // ponytail: 350ms debounce keeps us under Nominatim's 1 req/s policy for one user
    const t = setTimeout(async () => {
      try {
        const j = await (await fetch("/api/geo?suggest=" + encodeURIComponent(value))).json();
        setItems(j.suggestions || []); setOpen(true);
      } catch { setItems([]); }
    }, 350);
    return () => clearTimeout(t);
  }, [value]);

  function pick(label, at) {
    skip.current = true;
    setOpen(false); setItems([]); onChange(label); onPick?.(label, at);
  }

  function locate() {
    setMsg("");
    if (!navigator.geolocation) return setMsg("Location isn't available in this browser. Type your address instead.");
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      async ({ coords }) => {
        try {
          const j = await (await fetch(`/api/geo?lat=${coords.latitude}&lng=${coords.longitude}`)).json();
          if (j.place) { saveGeo(coords.latitude, coords.longitude); pick(j.place.label, { lat: j.place.lat, lng: j.place.lng }); }
          else setMsg("You seem to be outside San Francisco. Type an SF address instead.");
        } catch { setMsg("Couldn't look up your address. Type it instead."); }
        setLocating(false);
      },
      (err) => {
        setLocating(false);
        setMsg(err.code === 1 ? "Location is blocked. Allow it in your browser settings, or type your address." : "Couldn't get your location. Type your address instead.");
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
    );
  }

  // No address yet but the browser already gave us a position (onboarding, earlier visit):
  // reuse it instead of asking again.
  const used = useRef(false);
  useEffect(() => {
    if (!useSaved || used.current || value) return;
    used.current = true;
    try {
      const g = JSON.parse(localStorage.getItem(GEO_KEY) || "null");
      if (!g) return;
      fetch(`/api/geo?lat=${g.lat}&lng=${g.lng}`).then((r) => r.json()).then((j) => j.place && pick(j.place.label, { lat: j.place.lat, lng: j.place.lng })).catch(() => {});
    } catch {}
  }, []); // eslint-disable-line

  return (
    <div style={{ position: "relative", flex: 1, minWidth: "min(100%,240px)" }}>
      <div className="row" style={{ flexWrap: "nowrap" }}>
        <input
          style={{ width: "100%", minWidth: 0 }} value={value} placeholder={placeholder} autoComplete="street-address"
          onChange={(e) => onChange(e.target.value)}
          onFocus={() => items.length && setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          onKeyDown={(e) => { if (e.key === "Enter") { setOpen(false); onEnter?.(); } if (e.key === "Escape") setOpen(false); }}
        />
        <button type="button" className="go" disabled={locating} onClick={locate} title="Use my current location" aria-label="Use my current location" style={{ flex: "none" }}>
          {locating ? "Locating…" : <>📍<span className="loc-label"> My location</span></>}
        </button>
      </div>
      {open && items.length > 0 && (
        <ul role="listbox" style={{ position: "absolute", zIndex: 20, left: 0, right: 0, top: "100%", margin: "6px 0 0", padding: 6, listStyle: "none", background: "#0F2233", border: "1px solid var(--line)", borderRadius: 14, boxShadow: "0 12px 30px rgba(0,0,0,.4)" }}>
          {items.map((s, i) => (
            <li key={i} role="option" onMouseDown={(e) => { e.preventDefault(); pick(s.label, { lat: s.lat, lng: s.lng }); }} style={{ padding: "10px 12px", borderRadius: 10, cursor: "pointer" }}>
              {s.kind === "neighborhood" ? "🏘️ " : "📍 "}{s.label}
            </li>
          ))}
        </ul>
      )}
      {msg && <p className="muted" style={{ margin: "6px 2px 0" }}>{msg}</p>}
    </div>
  );
}
