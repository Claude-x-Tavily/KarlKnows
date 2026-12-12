"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { createClient } from "@supabase/supabase-js";
import { useAccount } from "@/components/Account";
import { Toast } from "@/components/ui";
import { api } from "@/lib/client";
import { COMMUNITIES, GROUPS, BASE_GROUPS, NEIGHBORS, seedMessages, communityFor, matchHelpers } from "@/lib/communitySeed";

// Neighborhood communities: one store, three backends.
//   demo  – the demo user; everything on this device, seeded, with scripted neighbors who answer back. Never touches Supabase.
//   live  – Supabase tables + Realtime (after supabase/migrations/20261212_communities.sql is run). Signed-out people can browse.
//   local – fallback when the tables aren't there yet (or can't be reached): same UI, saved on this device only (clearly labelled).
const Ctx = createContext(null);
export const useCommunity = () => useContext(Ctx);
const now = () => new Date().toISOString();
const rid = () => "m" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

// Every database request gives up after 20s, so nothing waits forever on a dead network.
const timedFetch = (url, opts = {}) => {
  if (opts.signal) return fetch(url, opts);
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), 20000);
  return fetch(url, { ...opts, signal: stop.signal }).finally(() => clearTimeout(timer));
};

let sbP = null;
function getSb() {
  if (!sbP) sbP = api("/api/config", undefined, { timeout: 10000 }).then((c) => {
    if (c.error) { sbP = null; return null; } // try again next time
    return c.supabase ? createClient(c.supabase.url, c.supabase.anonKey, { global: { fetch: timedFetch } }) : null;
  }).catch(() => null);
  return sbP;
}

const FAILED = "That didn't go through. Check your connection and try again.";

function freshLocal(demo) {
  return {
    v: 3, demo,
    memberships: demo ? { marina: { role: "admin", muted: false } } : {},
    groupJoined: demo ? ["marina-chestnut", "marina-nert", "marina-parents", "marina-seniors", "marina-3150-fillmore"] : [],
    lastRead: demo ? { "marina-chestnut": new Date(Date.now() - 50 * 60000).toISOString(), "marina-seniors": new Date(Date.now() - 90 * 60000).toISOString() } : {},
    messages: demo ? seedMessages() : [],   // real users start empty: no mocked chat outside demo
    created: [],                       // groups made on this device
    mySkills: demo ? ["CPR", "Spanish speaker"] : [], mySupplies: demo ? ["car (5 seats)", "water (10 gal)"] : [],
    myBlock: demo ? "Fillmore & Chestnut" : "",
    scripted: {},
  };
}

// Pure version of the community_act RPC, for demo/local mode.
function applyAct(msg, op, arg, uid, who) {
  const m = { ...msg, meta: { ...msg.meta }, reactions: { ...msg.reactions } };
  if (op === "react") {
    const l = new Set(m.reactions[arg] || []);
    l.has(uid) ? l.delete(uid) : l.add(uid);
    l.size ? (m.reactions[arg] = [...l]) : delete m.reactions[arg];
  } else if (op === "vote") {
    const v = {};
    for (const [k, l] of Object.entries(m.meta.votes || {})) v[k] = l.filter((x) => x !== uid);
    v[arg] = [...(v[arg] || []), uid];
    m.meta.votes = v;
  } else if (op === "checkin") {
    m.meta.answers = { ...(m.meta.answers || {}), [uid]: { status: arg, name: who, at: now() } };
  } else if (op === "claim") {
    Object.assign(m.meta, { status: "matched", claimedBy: uid, claimedName: who, claimedAt: now() });
  } else if (op === "pin" || op === "unpin") m.pinned = op === "pin";
  return m;
}

export function CommunityProvider({ children, alerts }) {
  const acct = useAccount() || {};
  const { demo, user, profile = {}, ready } = acct;
  const [mode, setMode] = useState(null);         // demo | live | local
  const [sb, setSb] = useState(null);
  const [S, setS] = useState(null);               // demo/local state (also used as cache shape for live)
  const [live, setLive] = useState({ communities: [], groups: [], members: [], neighbors: [], messages: [], groupJoined: [], lastRead: {} });
  const [typing, setTyping] = useState({});       // {groupId: "Rosa M."}
  const [toast, setToast] = useState(null);
  const [loadError, setLoadError] = useState(false);
  const [groupError, setGroupError] = useState({}); // {groupId: true} when its messages couldn't be loaded
  const timers = useRef([]);
  const myName = profile.name || user?.email?.split("@")[0] || "You";
  const uid = mode === "live" ? user?.id || null : "me";
  const KEY = demo ? "kk-community-demo" : "kk-community-local";

  // ---------- pick backend ----------
  useEffect(() => {
    if (!ready) return;
    if (demo) { setMode("demo"); return; }
    getSb().then(async (c) => {
      if (!c) return setMode("local");
      const { error } = await c.from("communities").select("id").limit(1);
      if (error) { console.warn("communities not reachable, keeping messages on this device", error.message); return setMode("local"); }
      setSb(c); setMode("live");
    });
  }, [ready, demo]);

  // ---------- demo/local persistence ----------
  useEffect(() => {
    if (mode !== "demo" && mode !== "local") return;
    let st;
    try { st = JSON.parse(localStorage.getItem(KEY) || "null"); } catch {}
    if (!st || st.v !== 3) st = freshLocal(mode === "demo");
    setS(st);
    const onStorage = (e) => { if (e.key === KEY && e.newValue) setS(JSON.parse(e.newValue)); };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [mode]); // eslint-disable-line
  useEffect(() => { if (S && (mode === "demo" || mode === "local")) try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} }, [S]); // eslint-disable-line
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  // ---------- live: load + realtime ----------
  const loadLive = useCallback(async () => {
    if (!sb) return;
    const [c, g] = await Promise.all([sb.from("communities").select("*").order("name"), sb.from("community_groups").select("*").order("sort")]);
    if (c.error || g.error) return setLoadError(true); // keep what is already on screen
    setLoadError(false);
    let members = [], gj = [], lastRead = {}, neighbors = [];
    if (user) {
      const [m, gm] = await Promise.all([
        sb.from("community_members").select("*").eq("user_id", user.id),
        sb.from("group_members").select("*").eq("user_id", user.id),
      ]);
      members = m.data || [];
      gj = (gm.data || []).map((x) => x.group_id);
      (gm.data || []).forEach((x) => (lastRead[x.group_id] = x.last_read_at));
      const cids = members.map((x) => x.community_id);
      if (cids.length) {
        const nb = await sb.from("community_members").select("user_id,community_id,display_name,role,skills,supplies,block").in("community_id", cids);
        neighbors = (nb.data || []).map((x) => ({ id: x.user_id, name: x.display_name || "Neighbor", community_id: x.community_id, role: x.role, skills: x.skills || [], supplies: x.supplies || [], block: x.block }));
      }
    }
    setLive((L) => ({ ...L, communities: c.data || [], groups: g.data || [], members, groupJoined: gj, lastRead, neighbors }));
  }, [sb, user]);
  useEffect(() => { if (mode === "live") loadLive(); }, [mode, loadLive]);
  useEffect(() => {
    if (mode !== "live" || !sb) return;
    const ch = sb.channel("kk-community")
      .on("postgres_changes", { event: "*", schema: "public", table: "community_messages" }, (p) => {
        setLive((L) => {
          let msgs = L.messages;
          if (p.eventType === "INSERT") msgs = msgs.some((x) => x.id === p.new.id) ? msgs.map((x) => (x.id === p.new.id ? p.new : x)) : [...msgs, p.new];
          if (p.eventType === "UPDATE") msgs = msgs.map((x) => (x.id === p.new.id ? p.new : x));
          if (p.eventType === "DELETE") msgs = msgs.filter((x) => x.id !== p.old.id);
          return { ...L, messages: msgs };
        });
      })
      .subscribe();
    return () => { sb.removeChannel(ch); };
  }, [mode, sb]);

  // ---------- unified view of the data ----------
  const data = useMemo(() => {
    if (mode === "live") {
      const memberships = Object.fromEntries(live.members.map((m) => [m.community_id, { role: m.role, muted: m.muted }]));
      const mine = live.members[0];
      return { communities: live.communities, groups: live.groups, messages: live.messages, memberships, groupJoined: live.groupJoined, lastRead: live.lastRead,
        neighbors: live.neighbors, mySkills: mine?.skills || [], mySupplies: mine?.supplies || [], myBlock: mine?.block || "" };
    }
    if (!S) return null;
    return { communities: COMMUNITIES, groups: [...(mode === "demo" ? GROUPS : BASE_GROUPS), ...(S.created || [])], messages: S.messages, memberships: S.memberships, groupJoined: S.groupJoined, lastRead: S.lastRead,
      neighbors: mode === "demo" ? NEIGHBORS : [], mySkills: S.mySkills, mySupplies: S.mySupplies, myBlock: S.myBlock };
  }, [mode, S, live]);

  const home = useMemo(() => (data ? communityFor(profile.neighborhood || profile.address, data.communities) : null), [data, profile.neighborhood, profile.address]);
  const isMember = (cid) => !!data?.memberships?.[cid];
  const canRead = (g) => g && (g.kind === "announcements" || data.groupJoined.includes(g.id));
  const roleIn = (cid) => data?.memberships?.[cid]?.role || null;

  // ---------- local helpers ----------
  const upd = (fn) => setS((s) => (s ? fn(s) : s));
  const addLocal = (msg) => upd((s) => ({ ...s, messages: [...s.messages, { id: rid(), user_id: null, reply_to: null, pinned: false, reactions: {}, meta: {}, created_at: now(), ...msg }] }));
  const actLocal = (id, op, arg, who, by) => upd((s) => ({ ...s, messages: s.messages.map((m) => (m.id === id ? applyAct(m, op, arg, by, who) : m)) }));
  const later = (ms, fn) => timers.current.push(setTimeout(fn, ms));
  // Scripted neighbor: shows "typing…" then posts.
  const say = (at, gid, n, body, extra = {}) => {
    later(at - 1400, () => setTyping((t) => ({ ...t, [gid]: n.name })));
    later(at, () => { setTyping((t) => ({ ...t, [gid]: null })); addLocal({ group_id: gid, author_name: n.name, author_role: n.role || "member", user_id: n.id, kind: "text", body, ...extra }); });
  };
  const nb = (id) => NEIGHBORS.find((n) => n.id === id);

  // ---------- actions ----------
  async function loadGroup(gid) {
    if (mode !== "live") return;
    const { data: rows, error } = await sb.from("community_messages").select("*").eq("group_id", gid).order("created_at", { ascending: false }).limit(150);
    setGroupError((e) => ({ ...e, [gid]: !!error }));
    if (error) return;
    setLive((L) => ({ ...L, messages: [...L.messages.filter((m) => m.group_id !== gid), ...(rows || []).reverse()] }));
  }
  function needAccount() {
    if (mode === "live" && !user) { setToast("Sign in to join and post. Browsing is open to everyone."); acct.openSignIn?.(); return true; }
    return false;
  }
  async function join(cid) {
    if (needAccount()) return;
    const annId = cid + "-announcements";
    if (mode === "live") {
      const { error } = await sb.from("community_members").insert({ community_id: cid, user_id: user.id, display_name: myName, skills: data.mySkills, supplies: data.mySupplies, block: data.myBlock || null });
      if (error && !/duplicate/.test(error.message)) return setToast(FAILED);
      await sb.from("group_members").insert({ group_id: cid + "-general", user_id: user.id });
      await loadLive();
    } else upd((s) => ({ ...s, memberships: { ...s.memberships, [cid]: { role: "member", muted: false } }, groupJoined: [...new Set([...s.groupJoined, cid + "-general"])] }));
    setToast("Joined. You'll get this community's announcements and alerts.");
    return annId;
  }
  async function leave(cid) {
    if (mode === "live") {
      const gids = data.groups.filter((g) => g.community_id === cid).map((g) => g.id);
      const a = await sb.from("group_members").delete().eq("user_id", user.id).in("group_id", gids);
      const b = await sb.from("community_members").delete().eq("community_id", cid).eq("user_id", user.id);
      if (a.error || b.error) setToast(FAILED);
      await loadLive();
    } else upd((s) => { const m = { ...s.memberships }; delete m[cid]; const gids = (mode === "demo" ? GROUPS : BASE_GROUPS).concat(s.created || []).filter((g) => g.community_id === cid).map((g) => g.id); return { ...s, memberships: m, groupJoined: s.groupJoined.filter((g) => !gids.includes(g)) }; });
  }
  async function joinGroup(gid) {
    if (needAccount()) return;
    const g = data.groups.find((x) => x.id === gid);
    if (g && !isMember(g.community_id)) await join(g.community_id);
    if (mode === "live") {
      const { error } = await sb.from("group_members").insert({ group_id: gid, user_id: user.id });
      if (error && !/duplicate/.test(error.message)) return setToast(FAILED);
      await loadLive(); loadGroup(gid);
    }
    else upd((s) => ({ ...s, groupJoined: [...new Set([...s.groupJoined, gid])] }));
  }
  async function leaveGroup(gid) {
    if (mode === "live") {
      const { error } = await sb.from("group_members").delete().eq("group_id", gid).eq("user_id", user.id);
      if (error) return setToast(FAILED);
      await loadLive();
    }
    else upd((s) => ({ ...s, groupJoined: s.groupJoined.filter((x) => x !== gid) }));
  }
  async function setMuted(cid, muted) {
    if (mode === "live") {
      const { error } = await sb.from("community_members").update({ muted }).eq("community_id", cid).eq("user_id", user.id);
      if (error) return setToast(FAILED);
      loadLive();
    }
    else upd((s) => ({ ...s, memberships: { ...s.memberships, [cid]: { ...s.memberships[cid], muted } } }));
  }
  async function createGroup(cid, name, emoji, description) {
    const id = cid + "-" + name.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 30) + "-" + Date.now().toString(36).slice(-4);
    const row = { id, community_id: cid, kind: "group", name, emoji: emoji || "💬", description, admin_only: false, sort: 90 };
    if (mode === "live") {
      if (needAccount()) return;
      const { error } = await sb.from("community_groups").insert(row);
      if (error) { setToast(error.message.includes("row-level") ? "Join the community first to create a group." : FAILED); return; }
      await sb.from("group_members").insert({ group_id: id, user_id: user.id });
      await loadLive();
      return id;
    }
    upd((s) => ({ ...s, created: [...(s.created || []), row], groupJoined: [...s.groupJoined, id] }));
    addLocal({ group_id: id, author_name: "Karl", author_role: "karl", kind: "system", body: `${myName} created "${name}".` });
    return id;
  }
  async function saveSkills(skills, supplies, block) {
    if (mode === "live") {
      if (needAccount()) return false;
      if (!Object.keys(data.memberships).length) { setToast("Join a community first, then save what you can offer."); return false; }
      const { error } = await sb.from("community_members").update({ skills, supplies, block: block || null }).eq("user_id", user.id);
      if (error) { setToast(FAILED); return false; }
      await loadLive();
      return true;
    }
    upd((s) => ({ ...s, mySkills: skills, mySupplies: supplies, myBlock: block }));
    return true;
  }
  function markRead(gid) {
    const t = now();
    if (mode === "live") { if (user && data.groupJoined.includes(gid)) sb.from("group_members").update({ last_read_at: t }).eq("group_id", gid).eq("user_id", user.id).then(() => {}); setLive((L) => ({ ...L, lastRead: { ...L.lastRead, [gid]: t } })); }
    else upd((s) => ({ ...s, lastRead: { ...s.lastRead, [gid]: t } }));
  }

  async function send(gid, { kind = "text", body = "", meta = {}, reply_to = null }) {
    if (needAccount()) return false;
    const g = data.groups.find((x) => x.id === gid);
    const role = roleIn(g.community_id) || "member";
    if (mode === "live") {
      const { error } = await sb.from("community_messages").insert({ group_id: gid, user_id: user.id, author_name: myName, author_role: role, kind, body, meta, reply_to });
      if (error) { setToast(error.message.includes("row-level") ? "Only admins and moderators can post here." : FAILED); return false; }
    } else addLocal({ group_id: gid, user_id: "me", author_name: myName, author_role: role, kind, body, meta, reply_to });
    if (mode === "demo") reactToDemoPost(gid, kind, body);
    if (/^@karl\b/i.test(body)) askKarlInGroup(gid, body.replace(/^@karl\s*/i, ""));
    return true;
  }
  async function act(id, op, arg) {
    if (needAccount()) return;
    if (mode === "live") {
      const { data: row, error } = await sb.rpc("community_act", { mid: id, op, arg: arg == null ? null : String(arg), who: myName });
      if (error || !row) return setToast(FAILED);
      setLive((L) => ({ ...L, messages: L.messages.map((m) => (m.id === id ? row : m)) }));
    } else actLocal(id, op, arg == null ? null : String(arg), myName, "me");
  }
  async function remove(id) {
    if (mode === "live") {
      const { error } = await sb.from("community_messages").delete().eq("id", id);
      if (error) return setToast(FAILED);
      setLive((L) => ({ ...L, messages: L.messages.filter((m) => m.id !== id) }));
    }
    else upd((s) => ({ ...s, messages: s.messages.filter((m) => m.id !== id) }));
  }

  // Karl in the chat: "@karl where's the nearest cooling center?" → a sourced answer posted as Karl.
  async function askKarlInGroup(gid, question) {
    const g = data.groups.find((x) => x.id === gid);
    const c = data.communities.find((x) => x.id === g.community_id);
    setTyping((t) => ({ ...t, [gid]: "Karl" }));
    const recent = data.messages.filter((m) => m.group_id === gid).slice(-20).map((m) => `${m.author_name} [${m.kind}]: ${m.body}`).join("\n");
    const r = await api("/api/community/karl", { mode: "ask", question, neighborhood: c?.neighborhood, group: g.name, recent, lang: profile.language, group_id: mode === "live" ? gid : undefined });
    setTyping((t) => ({ ...t, [gid]: null }));
    if (r.error) return setToast(r.error);
    const body = r.answer || "I couldn't find that right now.";
    const meta = { sources: (r.sources || []).slice(0, 3) };
    if (mode !== "live") addLocal({ group_id: gid, author_name: "Karl", author_role: "karl", kind: "text", body, meta });
    // Live but not stored by the server: show it to the person who asked.
    else if (!r.posted) setLive((L) => ({ ...L, messages: [...L.messages, { id: rid(), group_id: gid, user_id: null, author_name: "Karl", author_role: "karl", kind: "text", body, meta, reply_to: null, pinned: false, reactions: {}, created_at: now() }] }));
  }

  // Demo neighbors answer back so the room feels alive.
  function reactToDemoPost(gid, kind, body) {
    const text = body.toLowerCase();
    if (kind === "request") {
      const [h] = matchHelpers(body, NEIGHBORS.filter((n) => n.community_id === "marina"), "me");
      const n = h || nb("s1");
      say(3500, gid, n, `I can help with that${h ? ` (I have ${h.hits[0]})` : ""}. I'm at ${n.block}, heading over in 10 min.`);
      later(4200, () => upd((s) => { const last = [...s.messages].reverse().find((m) => m.group_id === gid && m.kind === "request" && m.user_id === "me"); return last ? { ...s, messages: s.messages.map((m) => (m.id === last.id ? applyAct(m, "claim", null, n.id, n.name) : m)) } : s; }));
    } else if (kind === "offer") {
      say(3200, gid, nb("s1"), "Thank you!! Mrs. Chen on my block could really use that. Can I send her your way?");
    } else if (kind === "checkin") {
      ["s2", "s3", "s6", "s4"].forEach((id, i) => later(2000 + i * 1800, () => upd((s) => { const last = [...s.messages].reverse().find((m) => m.group_id === gid && m.kind === "checkin"); const n = nb(id); return last ? { ...s, messages: s.messages.map((m) => (m.id === last.id ? applyAct(m, "checkin", id === "s4" ? "help" : "safe", n.id, n.name) : m)) } : s; })));
    } else if (kind === "poll") {
      ["s1", "s2", "s5"].forEach((id, i) => later(2500 + i * 1500, () => upd((s) => { const last = [...s.messages].reverse().find((m) => m.group_id === gid && m.kind === "poll"); return last ? { ...s, messages: s.messages.map((m) => (m.id === last.id ? applyAct(m, "vote", String(i % 2), id, nb(id).name) : m)) } : s; })));
    } else if (kind === "text" && !/^@karl/.test(text) && Math.random() < 0.7) {
      const n = nb(["s1", "s3", "s6"][Math.floor(Math.random() * 3)]);
      later(1800, () => upd((s) => { const last = [...s.messages].reverse().find((m) => m.group_id === gid && m.user_id === "me"); return last ? { ...s, messages: s.messages.map((m) => (m.id === last.id ? applyAct(m, "react", "👍", n.id, n.name) : m)) } : s; }));
    }
  }

  // ---------- official alerts auto-post into the neighborhood's announcements ----------
  useEffect(() => {
    if (!data || !alerts || alerts.error) return;
    const c = home || (mode === "demo" ? COMMUNITIES[0] : null);
    if (!c) return;
    // `alerts.alerts` already holds the NWS hazards. M4+ quakes are left to the quake effect below, which also opens a check-in.
    const items = (alerts.alerts || [])
      .filter((a) => a.severity !== "info" && !(a.severity !== "advisory" && /usgs\.gov\/earthquakes/.test(a.source || "")))
      .slice(0, 4);
    if (!items.length) return;
    const day = new Date().toISOString().slice(0, 10);
    const posts = items.map((a) => ({ key: (alerts.demo ? "demo-" : "") + day + "-" + String(a.title).toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 60), severity: a.severity, body: `${a.title}${a.what ? ": " + a.what : ""}${a.action ? " → " + a.action : ""}`, source: a.source }));
    if (mode === "live") {
      if (alerts.demo) return; // simulated alerts never go to the shared database
      const sent = JSON.parse(sessionStorage.getItem("kk-autopost") || "[]");
      const fresh = posts.filter((p) => !sent.includes(c.id + p.key));
      if (!fresh.length) return;
      sessionStorage.setItem("kk-autopost", JSON.stringify([...sent, ...fresh.map((p) => c.id + p.key)]));
      fetch("/api/community/alerts", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ community_id: c.id, posts: fresh }) }).then(() => loadGroup(c.id + "-announcements")).catch(() => {});
      return;
    }
    const gid = c.id + "-announcements";
    const have = new Set(S.messages.filter((m) => m.kind === "alert").map((m) => m.group_id + m.meta?.key));
    const fresh = posts.filter((p) => !have.has(gid + p.key));
    if (!fresh.length) return;
    fresh.forEach((p) => addLocal({ group_id: gid, author_name: "Karl (official alerts)", author_role: "karl", kind: "alert", body: p.body, meta: { key: p.key, severity: p.severity, source: p.source } }));
    if (mode === "demo" && alerts.demo && !S.scripted?.flood) runFloodScript(c);
  }, [alerts, mode, !!S, !!data, home?.id]); // eslint-disable-line

  // ---------- earthquakes (lib/conditions.js via /api/conditions): M4+ within 24h → Announcements alert + "mark yourself safe" ----------
  // Drills/simulations can dispatch window event "kk-quake" with {id, mag, place, url, time}; simulated ones stay on this device.
  const quakeRef = useRef(null);
  quakeRef.current = (q, simulated) => {
    if (!data || !q || !(q.mag >= 4)) return;
    const c = home || (mode === "demo" ? COMMUNITIES[0] : null);
    if (!c) return;
    const key = (simulated ? "demo-" : "") + "quake-" + q.id;
    const when = q.time ? new Date(q.time).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) : "just now";
    const body = `${simulated ? "Drill: " : ""}M${Number(q.mag).toFixed(1)} earthquake ${q.place || "near San Francisco"} at ${when}. Drop, cover, hold on during aftershocks. Check gas, water and neighbors.`;
    const ci = `${simulated ? "Drill: " : ""}M${Number(q.mag).toFixed(1)} earthquake. Are you safe? Tap below so neighbors and NERT know who needs help.`;
    if (mode === "live") {
      if (simulated) return;
      const sent = JSON.parse(sessionStorage.getItem("kk-autopost") || "[]");
      if (sent.includes(c.id + key)) return;
      sessionStorage.setItem("kk-autopost", JSON.stringify([...sent, c.id + key]));
      fetch("/api/community/alerts", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ community_id: c.id, posts: [{ key, severity: q.mag >= 5 ? "emergency" : "warning", body, source: q.url, checkin: ci }] }) }).then(() => loadGroup(c.id + "-announcements")).catch(() => {});
      return;
    }
    const gid = c.id + "-announcements";
    let added = false;
    setS((s) => {
      if (!s || s.messages.some((m) => m.group_id === gid && m.meta?.key === key)) return s;
      added = true;
      const base = { group_id: gid, user_id: null, reply_to: null, reactions: {}, created_at: now() };
      return { ...s, messages: [...s.messages,
        { ...base, id: rid(), author_name: "Karl (official alerts)", author_role: "karl", kind: "alert", body, meta: { key, severity: q.mag >= 5 ? "emergency" : "warning", source: q.url || "https://earthquake.usgs.gov/" }, pinned: false },
        { ...base, id: rid(), author_name: "Karl", author_role: "karl", kind: "checkin", body: ci, meta: { auto: true, key: key + "-ci", answers: {} }, pinned: true }] };
    });
    if (mode === "demo") later(300, () => { if (!added) return; const ans = [["s2", "safe"], ["s3", "safe"], ["s5", "safe"], ["s7", "help"], ["s1", "safe"]];
      ans.forEach(([id, st], i) => later(2000 + i * 1500, () => upd((s) => { const m = [...s.messages].reverse().find((x) => x.meta?.key === key + "-ci"); const n = nb(id); return m ? { ...s, messages: s.messages.map((x) => (x.id === m.id ? applyAct(x, "checkin", st, n.id, st === "help" ? n.name + " (bookshelf fell, ankle hurt)" : n.name) : x)) } : s; })));
      say(4000, "marina-chestnut", nb("s2"), "NERT activating. Meet at Marina Middle School yard. Smell gas? Shut off at the meter and get out.");
      later(6500, () => addLocal({ group_id: "marina-chestnut", author_name: "Grace L.", author_role: "member", user_id: "s7", kind: "request", body: "Bookshelf fell, I hurt my ankle and can't get down the stairs. Need someone with first aid.", meta: { category: "Medical", status: "open" } }));
    });
  };
  useEffect(() => {
    if (!data || !mode) return;
    let stop = false;
    const check = () => fetch("/api/conditions").then((r) => r.json()).then((j) => {
      if (stop) return;
      const recent = (j?.quakes?.latest || []).filter((q) => q.mag >= 4 && Date.now() - q.time < 24 * 3600e3);
      recent.slice(0, 1).forEach((q) => quakeRef.current(q, false));
    }).catch(() => {});
    check();
    const i = setInterval(check, 5 * 60000);
    const onSim = (e) => quakeRef.current({ id: "sim-" + Date.now(), mag: 5.1, place: "near San Francisco", time: Date.now(), ...(e.detail || {}) }, true);
    window.addEventListener("kk-quake", onSim);
    return () => { stop = true; clearInterval(i); window.removeEventListener("kk-quake", onSim); };
  }, [mode, !!data, home?.id]); // eslint-disable-line

  // The demo's big moment: a flood warning lands, Karl opens a safety check-in, neighbors respond and help each other.
  function runFloodScript(c) {
    upd((s) => ({ ...s, scripted: { ...s.scripted, flood: true } }));
    const ann = c.id + "-announcements", blk = "marina-chestnut", sen = "marina-seniors";
    later(1200, () => addLocal({ group_id: ann, author_name: "Karl", author_role: "karl", kind: "checkin", body: "Flash flood warning for the Marina. Are you safe? Tap below so neighbors and NERT know who needs help.", meta: { auto: true, answers: {} }, pinned: true }));
    const answers = [["s2", "safe"], ["s3", "safe"], ["s7", "help"], ["s6", "safe"], ["s5", "safe"], ["s1", "safe"]];
    answers.forEach(([id, st], i) => later(3000 + i * 1600, () => upd((s) => { const ci = [...s.messages].reverse().find((m) => m.group_id === ann && m.kind === "checkin" && m.meta?.auto); const n = nb(id); return ci ? { ...s, messages: s.messages.map((m) => (m.id === ci.id ? applyAct(m, "checkin", st, n.id, st === "help" ? n.name + " (water in garage)" : n.name) : m)) } : s; })));
    say(4500, blk, nb("s1"), "Water is ankle-deep at Chestnut & Scott already. Don't park on Scott!");
    later(7000, () => addLocal({ group_id: blk, author_name: "Grace L.", author_role: "member", user_id: "s7", kind: "request", body: "Water coming into my garage on Beach St. Need sandbags and someone to help lift boxes, I can't carry much.", meta: { category: "Supplies", status: "open" } }));
    say(10500, blk, nb("s4"), "On my way Grace, bringing plywood and the drill to block the door.");
    later(11200, () => upd((s) => { const r = [...s.messages].reverse().find((m) => m.group_id === blk && m.kind === "request" && m.user_id === "s7"); return r ? { ...s, messages: s.messages.map((m) => (m.id === r.id ? applyAct(m, "claim", null, "s4", "Ben A.") : m)) } : s; }));
    later(9000, () => addLocal({ group_id: blk, author_name: "Jules K.", author_role: "member", user_id: "s3", kind: "offer", body: "Generator is running. Anyone on oxygen or CPAP who loses power, bring your device to 2300 Chestnut garage.", meta: { category: "Power", status: "open" } }));
    say(13000, sen, nb("s5"), "Going door to door on Fillmore for Mrs. Chen and Mr. Alvarez now. Will report back.");
    later(14000, () => setToast("Your neighborhood is responding: 1 person needs help, 2 offers nearby. Open Neighbors."));
  }

  // ---------- derived: unread + check-in heat for the map ----------
  const unread = useMemo(() => {
    if (!data) return {};
    const u = {};
    for (const m of data.messages) {
      const g = data.groups.find((x) => x.id === m.group_id);
      if (!g || !isMember(g.community_id) || (g.kind !== "announcements" && !data.groupJoined.includes(g.id)) || m.user_id === uid) continue;
      if (!data.lastRead[g.id] || m.created_at > data.lastRead[g.id]) u[g.id] = (u[g.id] || 0) + 1;
    }
    return u;
  }, [data, uid]); // eslint-disable-line
  const totalUnread = Object.values(unread).reduce((a, b) => a + b, 0);

  // Safety check-ins as map points (privacy: neighbor's rough block, or the community centroid). Live map reads
  // window "kk-checkins" events / localStorage kk-checkins on device, or GET /api/community/heat for everyone.
  useEffect(() => {
    if (!data) return;
    const pts = [];
    for (const m of data.messages) {
      if (m.kind !== "checkin") continue;
      const g = data.groups.find((x) => x.id === m.group_id); const c = g && data.communities.find((x) => x.id === g.community_id);
      for (const [who, a] of Object.entries(m.meta?.answers || {})) {
        const n = data.neighbors.find((x) => x.id === who);
        const j = () => (Math.random() - 0.5) * 0.004;
        const base = n?.lat ? n : c; if (!base?.lat) continue;
        pts.push({ lat: base.lat + (n?.lat ? 0 : j()), lng: base.lng + (n?.lat ? 0 : j()), status: a.status, community: c?.id, at: a.at || m.created_at });
      }
    }
    try { localStorage.setItem("kk-checkins", JSON.stringify(pts)); window.dispatchEvent(new CustomEvent("kk-checkins", { detail: pts })); } catch {}
  }, [data]);

  useEffect(() => { if (toast) { const t = setTimeout(() => setToast(null), 5000); return () => clearTimeout(t); } }, [toast]);

  const value = data && mode ? {
    mode, uid, myName, ...data, home, unread, totalUnread, typing, toast, setToast,
    loadError, reload: loadLive, groupError, isMember, canRead, roleIn, join, leave, joinGroup, leaveGroup, setMuted, createGroup, saveSkills, markRead, send, act, remove, loadGroup,
    signedIn: mode !== "live" || !!user,
  } : { loading: true, unread: {}, totalUnread: 0 };
  // The toast lives here so it shows on every screen, not only on Neighbors.
  return <Ctx.Provider value={value}>{children}{toast && <Toast>{toast}</Toast>}</Ctx.Provider>;
}
