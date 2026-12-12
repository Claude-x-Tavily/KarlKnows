"use client";
// Shared building blocks. Styles live in app/globals.css.
import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";

const PATHS = {
  home: "M3 11.5 12 4l9 7.5M5.5 10v10h13V10",
  shield: "M12 3 4.5 6v6c0 4.5 3.2 7.8 7.5 9 4.3-1.2 7.5-4.5 7.5-9V6L12 3Z",
  bolt: "M13 3 5 13.5h6L10 21l8-10.500h-6L13 3Z",
  people: "M9 11a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7Zm-6.500 9c.5-3.5 3-5.5 6.500-5.5s6 2 6.500 5.5M16 4.500a3.500 3.500 0 0 1 0 6.500M17.500 14.800c2.3.6 3.6 2.4 4 5.2",
  menu: "M4 7h16M4 12h16M4 17h16",
  close: "M6 6l12 12M18 6 6 18",
  phone: "M6.500 3.500 9 8l-2 2c1.3 3 4 5.700 7 7l2-2 4.500 2.500c-.3 2.300-1.800 3.500-4 3.500C9 21 3 15 3 7.500c0-2.200 1.200-3.700 3.500-4Z",
  text: "M4 5h16v11H9l-5 4V5Z",
  alert: "M12 4 2.500 20h19L12 4Zm0 6v4.500M12 17.500v.5",
  check: "M5 12.500 10 17.500 19 7",
  chevron: "M9 5l7 7-7 7",
  back: "M15 5l-7 7 7 7",
  pin: "M12 21s-7-6.200-7-11.500a7 7 0 0 1 14 0C19 14.800 12 21 12 21Zm0-9a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5Z",
  mic: "M12 15a3.500 3.500 0 0 0 3.500-3.500v-5a3.500 3.500 0 0 0-7 0v5A3.500 3.500 0 0 0 12 15Zm-6.500-4a6.500 6.500 0 0 0 13 0M12 17.500V21",
  sound: "M4 9.500h4l5-4.500v14l-5-4.500H4v-5Zm12.500-.5a4.500 4.500 0 0 1 0 6M19 6.500a8 8 0 0 1 0 11",
  stop: "M7 7h10v10H7z",
  search: "M10.500 17a6.500 6.500 0 1 0 0-13 6.500 6.500 0 0 0 0 13ZM15.500 15.500 20 20",
  map: "M9 4 3.500 6v14L9 18l6 2 5.500-2V4L15 6 9 4Zm0 0v14m6-12v14",
  clipboard: "M9 4h6v3H9V4Zm0 1.500H5.500V21h13V5.500H15M8.500 12h7M8.500 16h5",
  drop: "M12 3.500s-6.500 7-6.500 11.500a6.500 6.500 0 0 0 13 0c0-4.500-6.500-11.500-6.500-11.500Z",
  camera: "M4 8h3.500L9 5.500h6L16.500 8H20v11H4V8Zm8 8.500a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7Z",
  trash: "M5 7h14M10 4h4M7 7l1 13h8l1-13",
  send: "M4 12 20 4l-6 16-3-6.500L4 12Z",
  plus: "M12 5v14M5 12h14",
  bell: "M6 16V11a6 6 0 0 1 12 0v5l2 2H4l2-2Zm4 4.500h4",
  user: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-8 8.500c.8-4 4-6 8-6s7.2 2 8 6",
  sun: "M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM12 2v2.500M12 19.500V22M2 12h2.500M19.500 12H22M4.900 4.900l1.800 1.800M17.300 17.300l1.8 1.800M19.100 4.900l-1.800 1.800M6.700 17.300l-1.800 1.800",
  moon: "M20 14.500A8.500 8.500 0 0 1 9.500 4a8.500 8.500 0 1 0 10.500 10.500Z",
  info: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Zm0-10v6M12 7.500v.5",
};
export function Icon({ name, size = 20, ...rest }) {
  return (
    <svg className="icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" {...rest}>
      <path d={PATHS[name] || PATHS.info} />
    </svg>
  );
}

const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]):not([type=hidden]),select,textarea,summary,[tabindex]:not([tabindex="-1"])';
const stack = []; // open dialogs, so Escape and Tab only act on the top one

// Modal dialog (variant "sheet" slides up from the bottom on phones). Rendered at <body>, so no
// animated ancestor can trap it. Moves focus in, traps it, closes on Escape, restores it on close.
export function Dialog({ title, onClose, children, footer, variant = "centered", className = "", hideTitle = false, labelledBy }) {
  const box = useRef(null);
  const id = useId();
  const [mounted, setMounted] = useState(false);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => setMounted(true), []);
  useEffect(() => {
    if (!mounted) return;
    const before = document.activeElement;
    stack.push(id);
    document.body.classList.add("dialog-open");
    const el = box.current;
    (el.querySelector("[autofocus],[data-autofocus]") || el).focus({ preventScroll: true });
    const key = (e) => {
      if (stack[stack.length - 1] !== id) return;
      if (e.key === "Escape") { e.preventDefault(); closeRef.current?.(); }
      if (e.key !== "Tab") return;
      const f = [...el.querySelectorAll(FOCUSABLE)].filter((x) => x.checkVisibility?.() ?? true);
      if (!f.length) return e.preventDefault();
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && (document.activeElement === first || document.activeElement === el)) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("keydown", key);
      stack.splice(stack.indexOf(id), 1);
      if (!stack.length) document.body.classList.remove("dialog-open");
      before?.focus?.({ preventScroll: true });
    };
  }, [mounted, id]);
  if (!mounted) return null;
  return createPortal(
    <div className={"dlg-back " + variant} onPointerDown={(e) => e.target === e.currentTarget && closeRef.current?.()}>
      <div ref={box} className={"dlg " + className} role="dialog" aria-modal="true" aria-labelledby={labelledBy || id + "-t"} tabIndex={-1}>
        {title && (
          <div className={"dlg-head" + (hideTitle ? " sr" : "")}>
            <h2 id={id + "-t"}>{title}</h2>
            {onClose && <button type="button" className="btn quiet icon-only" onClick={onClose} aria-label="Close"><Icon name="close" /></button>}
          </div>
        )}
        <div className="dlg-body">{children}</div>
        {footer && <div className="dlg-foot">{footer}</div>}
      </div>
    </div>,
    document.body
  );
}

export function Confirm({ title, body, yes = "Delete", onYes, onClose }) {
  return (
    <Dialog title={title} onClose={onClose} footer={<>
      <button type="button" className="btn" onClick={onClose} data-autofocus>Cancel</button>
      <button type="button" className="btn danger" onClick={() => { onYes(); onClose(); }}>{yes}</button>
    </>}>
      {body && <p>{body}</p>}
    </Dialog>
  );
}

export function Toast({ children }) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  return mounted ? createPortal(<div className="toast" role="status">{children}</div>, document.body) : null;
}

// A labelled form control. Pass the control as children; the label wraps it.
export function Field({ label, hint, error, children, className = "" }) {
  return (
    <label className={"field " + className}>
      <span className="field-l">{label}</span>
      {children}
      {hint && <span className="field-h">{hint}</span>}
      {error && <span className="field-e" role="alert">{error}</span>}
    </label>
  );
}

export function ErrorNote({ children, onRetry }) {
  return (
    <div className="note error" role="alert">
      <Icon name="alert" />
      <div>{children}{onRetry && <><br /><button type="button" className="btn" onClick={onRetry}>Try again</button></>}</div>
    </div>
  );
}

// Placeholder that holds space while something loads.
export function Loading({ label, lines = 3 }) {
  return (
    <div className="skeleton" role="status">
      <span className="sr">{label || "Loading"}</span>
      {Array.from({ length: lines }, (_, i) => <i key={i} aria-hidden="true" />)}
    </div>
  );
}

export function Empty({ children, action }) {
  return <div className="empty"><p>{children}</p>{action}</div>;
}

// A source link that never throws on a bad URL.
export function Src({ url, label }) {
  let host;
  try { const u = new URL(url); if (!/^https?:$/.test(u.protocol)) return null; host = u.hostname.replace(/^www\./, ""); } catch { return null; }
  return <a className="src" href={url} target="_blank" rel="noreferrer">↗ {label || host}</a>;
}

// Turns phone numbers inside a sentence into tap-to-call links.
const PHONE = /(\b1[-. ]?)?\(?\b\d{3}\)?[-. ]\d{3}[-. ]\d{4}\b|\b(?:311|211|911)\b/g;
export function PhoneText({ children }) {
  const s = String(children ?? "");
  const out = [];
  let last = 0;
  for (const m of s.matchAll(PHONE)) {
    out.push(s.slice(last, m.index), <a key={m.index} className="tel" href={"tel:" + m[0].replace(/\D/g, "")}>{m[0]}</a>);
    last = m.index + m[0].length;
  }
  out.push(s.slice(last));
  return <>{out}</>;
}

export const count = (n, one, many = one + "s") => `${n} ${n === 1 ? one : many}`;
export const clock = (t) => new Date(t).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: "America/Los_Angeles" });
export const setTool = (view, tool) => window.dispatchEvent(new CustomEvent("kk:go", { detail: { view, tool } }));
