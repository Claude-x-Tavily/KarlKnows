"use client";
// Long waits: an honest duration and a way out, plus the small request helpers the Prepare tools share.
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/lib/client";

// We can't see the server's real progress, so we show elapsed time instead of ticking off made-up steps.
export function Steps({ about = "about 30 seconds", label = "Karl is working", onCancel }) {
  const [s, setS] = useState(0);
  useEffect(() => { const t = setInterval(() => setS((x) => x + 1), 1000); return () => clearInterval(t); }, []);
  return (
    <div className="wait">
      <p role="status"><b>{label}.</b> This usually takes {about}.</p>
      <p className="muted" aria-hidden="true">{s} seconds so far</p>
      <div className="skeleton" aria-hidden="true"><i /><i /><i /></div>
      {onCancel && <button type="button" className="btn" onClick={onCancel}>Cancel</button>}
    </div>
  );
}

// One cancellable request at a time: a newer run or Cancel discards the older answer.
export function useTask() {
  const [state, setState] = useState({ busy: false, data: null, cancelled: false });
  const ctl = useRef(null);
  const run = useCallback(async (path, body, opts) => {
    ctl.current?.abort();
    const c = new AbortController();
    ctl.current = c;
    setState({ busy: true, data: null, cancelled: false });
    const data = await api(path, body, { ...opts, signal: c.signal });
    if (ctl.current !== c) return null;
    ctl.current = null;
    setState({ busy: false, data, cancelled: false });
    return data;
  }, []);
  const cancel = useCallback(() => {
    ctl.current?.abort();
    ctl.current = null;
    setState({ busy: false, data: null, cancelled: true });
  }, []);
  useEffect(() => () => ctl.current?.abort(), []);
  return { ...state, run, cancel };
}

// A list that shows the first few items and keeps the rest one tap away.
export function Capped({ items = [], render, max = 5, as: List = "ul", className }) {
  const [all, setAll] = useState(false);
  if (!items.length) return null;
  const hidden = items.length - max;
  return (
    <>
      <List className={className}>{(all ? items : items.slice(0, max)).map((x, i) => <li key={i}>{render ? render(x, i) : x}</li>)}</List>
      {hidden > 0 && <button type="button" className="linkish" aria-expanded={all} onClick={() => setAll(!all)}>{all ? "Show fewer" : `Show ${hidden} more`}</button>}
    </>
  );
}

// Splits a paragraph so a screen can lead with the first couple of sentences.
export const sentences = (text) =>
  String(text || "").split(/(?<=[.!?])(?<![ap]\.m\.)\s+(?=[\p{Lu}\p{N}¿¡])|(?<=[。！？])/u).map((s) => s.trim()).filter(Boolean);
