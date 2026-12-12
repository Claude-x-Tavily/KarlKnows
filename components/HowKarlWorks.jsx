"use client";
import { useEffect, useRef, useState } from "react";

// Desktop-only info button in the header. Opens on hover, click or keyboard.
export default function HowKarlWorks() {
  const [open, setOpen] = useState(false);
  const box = useRef(null);
  const timer = useRef(null);
  const show = () => { clearTimeout(timer.current); setOpen(true); };
  const hide = () => { clearTimeout(timer.current); timer.current = setTimeout(() => setOpen(false), 180); };
  useEffect(() => {
    if (!open) return;
    const key = (e) => e.key === "Escape" && setOpen(false);
    const out = (e) => !box.current?.contains(e.target) && setOpen(false);
    document.addEventListener("keydown", key);
    document.addEventListener("pointerdown", out);
    return () => { document.removeEventListener("keydown", key); document.removeEventListener("pointerdown", out); };
  }, [open]);
  useEffect(() => () => clearTimeout(timer.current), []);
  return (
    <div className="how" ref={box} onMouseEnter={show} onMouseLeave={hide} onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setOpen(false)}>
      <button type="button" className="how-btn" aria-label="How Karl works" aria-expanded={open} aria-controls="how-pop" onClick={show}>i</button>
      {open && (
        <div id="how-pop" className="how-pop" role="region" aria-label="How Karl works">
          <p className="how-lead">Karl tells you whether a claim is still true, then what to do.</p>
          <p><b>Tavily finds it.</b> It searches live news and official San Francisco pages.</p>
          <p><b>Claude checks it.</b> It compares sources and dates, then says if a claim is confirmed, false, outdated or unverified.</p>
          <p><b>You act on it.</b> Karl gives you next steps, with links to the sources.</p>
        </div>
      )}
    </div>
  );
}
