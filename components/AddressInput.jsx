"use client";
import { useEffect, useId, useRef, useState } from "react";
import { api } from "@/lib/client";
import { Icon, count } from "@/components/ui";

// Address box with typeahead and a "use my location" button.
// onPick(label) fires when the user chooses a suggestion or asks for their location.
const GEO_KEY = "kk-geo"; // shared with Onboarding so the browser only asks once
const saveGeo = (lat, lng) => { try { localStorage.setItem(GEO_KEY, JSON.stringify({ lat, lng, at: Date.now() })); } catch {} };

export default function AddressInput({ value, onChange, onPick, onEnter, placeholder, useSaved = false, label = "Address or neighborhood", id }) {
  const auto = useId();
  const inputId = id || auto + "-in";
  const listId = auto + "-list";
  const [items, setItems] = useState([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [msg, setMsg] = useState("");
  const [locating, setLocating] = useState(false);
  const skip = useRef(false);
  const input = useRef(null);
  const latest = useRef(value);
  latest.current = value;

  useEffect(() => {
    if (skip.current) { skip.current = false; return; }
    if (value.trim().length < 2) { setItems([]); return; }
    let stale = false;
    // ponytail: 350ms debounce keeps us under Nominatim's 1 req/s policy for one user
    const t = setTimeout(async () => {
      const j = await api("/api/geo", { suggest: value }, { timeout: 15000 });
      if (stale) return;
      setItems(j.suggestions || []); setActive(-1);
      // Only open while the person is in the box, not when the value was filled in for them.
      setOpen(document.activeElement === input.current);
    }, 350);
    return () => { stale = true; clearTimeout(t); };
  }, [value]);

  const shown = open && items.length > 0;
  useEffect(() => {
    if (shown && active >= 0) document.getElementById(`${listId}-${active}`)?.scrollIntoView({ block: "nearest" });
  }, [shown, active, listId]);

  function fill(text) {
    skip.current = text !== latest.current;
    setOpen(false); setItems([]); setActive(-1); onChange(text);
  }
  function pick(text, at) { fill(text); onPick?.(text, at); }

  function onKeyDown(e) {
    if (e.nativeEvent.isComposing) return; // typing Chinese etc.: Enter confirms the characters
    if ((e.key === "ArrowDown" || e.key === "ArrowUp") && items.length) {
      e.preventDefault();
      if (!shown) { setOpen(true); setActive(e.key === "ArrowDown" ? 0 : items.length - 1); return; }
      const step = e.key === "ArrowDown" ? 1 : -1;
      setActive((i) => (i < 0 && step < 0 ? items.length - 1 : (i + step + items.length) % items.length));
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (shown && items[active]) { const s = items[active]; return pick(s.label, { lat: s.lat, lng: s.lng }); }
      setOpen(false); onEnter?.();
    } else if (e.key === "Escape" && shown) {
      e.preventDefault();
      e.nativeEvent.stopImmediatePropagation(); // close the list only, not a surrounding dialog
      setOpen(false); setActive(-1);
    }
  }

  function locate() {
    setMsg("");
    if (!navigator.geolocation) return setMsg("Location isn't available in this browser. Type your address instead.");
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      async ({ coords }) => {
        const j = await api("/api/geo", { lat: coords.latitude, lng: coords.longitude }, { timeout: 15000 });
        if (j.place) { saveGeo(coords.latitude, coords.longitude); pick(j.place.label, { lat: j.place.lat, lng: j.place.lng }); }
        else if (j.outside) setMsg("You seem to be outside San Francisco. Type an SF address instead.");
        else setMsg("Couldn't look up your address. Type it instead.");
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
  // fill the box from it. Filling is not choosing: nothing is planned until the person asks.
  const used = useRef(false);
  useEffect(() => {
    if (!useSaved || used.current || value) return;
    used.current = true;
    let g = null;
    try { g = JSON.parse(localStorage.getItem(GEO_KEY) || "null"); } catch {}
    if (!g) return;
    api("/api/geo", { lat: g.lat, lng: g.lng }, { timeout: 15000 }).then((j) => { if (j.place && !latest.current) fill(j.place.label); });
  }, []); // eslint-disable-line

  return (
    <div className="addr">
      <label className="field-l" htmlFor={inputId}>{label}</label>
      <div className="addr-box">
        <input
          id={inputId} ref={input} value={value} placeholder={placeholder} autoComplete="off"
          role="combobox" aria-autocomplete="list" aria-expanded={shown} aria-controls={listId}
          aria-activedescendant={shown && active >= 0 ? `${listId}-${active}` : undefined}
          onChange={(e) => onChange(e.target.value)}
          onFocus={() => items.length && setOpen(true)}
          onBlur={() => setOpen(false)}
          onKeyDown={onKeyDown}
        />
        <ul className="addr-list" id={listId} role="listbox" aria-label="Address suggestions" hidden={!shown}>
          {shown && items.map((s, i) => (
            <li key={i} id={`${listId}-${i}`} role="option" aria-selected={i === active}
              onMouseDown={(e) => e.preventDefault()} onClick={() => pick(s.label, { lat: s.lat, lng: s.lng })}>
              <Icon name={s.kind === "neighborhood" ? "home" : "pin"} />
              <span>{s.label}</span>
            </li>
          ))}
        </ul>
      </div>
      <p className="sr" role="status">{shown ? `${count(items.length, "suggestion")}. Use the up and down arrows to choose.` : ""}</p>
      <button type="button" className="btn addr-loc" disabled={locating} onClick={locate}>
        <Icon name="pin" /> {locating ? "Finding you…" : "Use my location"}
      </button>
      {msg && <p className="muted addr-msg" role="alert">{msg}</p>}
    </div>
  );
}
