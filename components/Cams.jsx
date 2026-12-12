"use client";
import { useEffect, useRef, useState } from "react";
import { CAMS } from "@/lib/cams";
import { clock } from "@/components/ui";

const EVERY = 30000;
const STALE = 15 * 60 * 1000;
const FIRST = 4;
const head = (url) => fetch(url, { method: "HEAD", cache: "no-store" });

// Caltrans serves a mostly one-colour card ("Temporarily Unavailable") or a blank frame when a camera
// is down. Returns true when most of the picture is a single shade, null when it can't be checked.
function looksBlank(img) {
  try {
    const c = document.createElement("canvas");
    c.width = 32; c.height = 18;
    const g = c.getContext("2d", { willReadFrequently: true });
    g.drawImage(img, 0, 0, 32, 18);
    const d = g.getImageData(0, 0, 32, 18).data;
    const bins = {};
    for (let i = 0; i < d.length; i += 4) {
      const k = `${d[i] >> 4},${d[i + 1] >> 4},${d[i + 2] >> 4}`;
      bins[k] = (bins[k] || 0) + 1;
    }
    return Math.max(...Object.values(bins)) / (d.length / 4) > 0.65;
  } catch { return null; }
}

function Cam({ cam }) {
  const box = useRef(null);
  const [seen, setSeen] = useState(false);
  const [t, setT] = useState(null);
  const [frame, setFrame] = useState(null); // "ok" | "blank" | "failed" | "unchecked"
  const [at, setAt] = useState(null); // when Caltrans last updated the picture

  useEffect(() => {
    const io = new IntersectionObserver(([e]) => setSeen(e.isIntersecting), { rootMargin: "100px" });
    io.observe(box.current);
    return () => io.disconnect();
  }, []);

  // Fetch and refresh only while the camera is on screen and the tab is visible.
  useEffect(() => {
    if (!seen) return;
    let dead = false;
    const tick = () => {
      if (document.hidden) return;
      setT(Date.now());
      head(cam.img).then((r) => {
        const m = r.ok && r.headers.get("last-modified");
        if (!dead) setAt(m ? Date.parse(m) : null);
      }).catch(() => { if (!dead) setAt(null); });
    };
    tick();
    const i = setInterval(tick, EVERY);
    document.addEventListener("visibilitychange", tick);
    return () => { dead = true; clearInterval(i); document.removeEventListener("visibilitychange", tick); };
  }, [seen, cam.img]);

  const old = at && Date.now() - at > STALE;
  const live = frame === "ok" && at && !old;
  const down = frame === "blank" || frame === "failed";
  const status = !frame ? "Loading picture…"
    : down ? "No picture right now"
    : live ? `Live, updated ${clock(at)}`
    : old ? `Not live. Last updated ${clock(at)}`
    : at ? `Updated ${clock(at)}` : "Update time unknown";

  return (
    <figure className="cam" ref={box}>
      {t ? (
        <img
          src={`${cam.img}?t=${t}`} crossOrigin="anonymous" loading="lazy" className={down ? "down" : ""}
          alt={down ? `${cam.name}: camera unavailable` : `Traffic camera at ${cam.name}`}
          onLoad={(e) => { const b = looksBlank(e.currentTarget); setFrame(b === null ? "unchecked" : b ? "blank" : "ok"); }}
          onError={() => setFrame("failed")}
        />
      ) : <div className="cam-hold" />}
      <figcaption>
        <b>{cam.name}</b>
        <span className="muted">{live && <span className="cam-dot" aria-hidden="true" />}{status}</span>
      </figcaption>
    </figure>
  );
}

export function Cams() {
  const [list, setList] = useState(null);
  const [all, setAll] = useState(false);
  useEffect(() => {
    let dead = false;
    // Put cameras that are sending a real picture first (the "unavailable" card is a very small file).
    Promise.all(CAMS.map((c) => head(c.img).then((r) => Number(r.headers.get("content-length")) || 0).catch(() => 0)))
      .then((sizes) => { if (!dead) setList(CAMS.map((c, i) => [c, sizes[i] > 15000 ? 0 : 1]).sort((a, b) => a[1] - b[1]).map((x) => x[0])); });
    return () => { dead = true; };
  }, []);
  if (!list) return <p className="muted" role="status">Loading traffic cameras…</p>;
  return (
    <div className="prep">
      <div className="cams">{(all ? list : list.slice(0, FIRST)).map((c) => <Cam key={c.img} cam={c} />)}</div>
      {list.length > FIRST && <button type="button" className="btn" aria-expanded={all} onClick={() => setAll(!all)}>{all ? "Show fewer cameras" : `More cameras (${list.length - FIRST})`}</button>}
      <p className="muted small">Cameras: Caltrans.</p>
    </div>
  );
}
