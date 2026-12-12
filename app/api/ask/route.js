// "Ask Karl": an agent loop. Claude plans, calls Karl's capabilities as tools (in parallel when it can),
// and streams one personalized answer. Streams NDJSON events so the UI can show each step live.
import { tavilySearch, tavilyExtract, tavilyResearch } from "@/lib/tavily";
import { recall, remember } from "@/lib/memory";
import { getConditions } from "@/lib/conditions";
import { GET as alertsGET } from "../alerts/route";
import { GET as floodGET } from "../flood/route";
import { POST as powerPOST } from "../power/route";
import { POST as briefingPOST } from "../briefing/route";
import { POST as rumorPOST } from "../rumor/route";
import { POST as checkonPOST } from "../checkon/route";
import { POST as aftermathPOST } from "../aftermath/route";

export const maxDuration = 300;
// Low latency: Haiku drives the chat (plans, picks tools, writes). Override with ASK_MODEL.
const MODEL = process.env.ASK_MODEL || "claude-haiku-5-5";
const TOOL_TIMEOUT_MS = 12000;
const BASE = "http://karl.local";

// Pass each route's real path: cachedRoute keys on it, so a shared path can return another tool's cached answer.
const get = async (h, path) => (await h(new Request(BASE + path))).json();
const post = async (h, path, body) =>
  (await h(new Request(BASE + path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }))).json();

const TOOLS = [
  { name: "quakes_and_tides", label: "Quakes and tides", description: "Live USGS earthquakes within 100 km of SF in the last 7 days (magnitude, place, time) and NOAA San Francisco tide predictions (highs/lows, next 72h). Use for 'was that a quake?', aftershocks, 'when is high tide?', king tides and coastal flooding timing.",
    input_schema: { type: "object", properties: {} } },
  { name: "karl_memory", label: "Karl's memory", description: "Karl's memory for this person and their area: their past questions and answers, what neighbors recently asked, past risk briefings for the area, recent community rumor checks, and the street's real history of flooding/outages (Tavily). Call it in your first round for anything about their home or area.",
    input_schema: { type: "object", properties: { area: { type: "string", description: "street address or neighborhood" } } } },
  { name: "tavily_search", label: "Web search", description: "Search the live web with Tavily. Use for anything current or specific not covered by the other tools. Returns titles, urls, snippets and a short answer.",
    input_schema: { type: "object", properties: { query: { type: "string" }, topic: { type: "string", enum: ["general", "news"] }, time_range: { type: "string", enum: ["day", "week", "month", "year"] } }, required: ["query"] } },
  { name: "tavily_extract", label: "Reading pages", description: "Read the full text of up to 3 web pages (official SF pages, news articles) to confirm details before you rely on them.",
    input_schema: { type: "object", properties: { urls: { type: "array", items: { type: "string" }, maxItems: 3 } }, required: ["urls"] } },
  { name: "tavily_research", label: "Deeper research", description: "Slow (30-50s) multi-source deep research report. Only use for broad questions that need synthesis across many sources, never for quick facts.",
    input_schema: { type: "object", properties: { question: { type: "string" } }, required: ["question"] } },
  { name: "sf_live_alerts", label: "Live SF alerts", description: "Current official NWS alerts and last-24h emergency news for San Francisco, triaged by severity.",
    input_schema: { type: "object", properties: {} } },
  { name: "flood_outlook", label: "Flood watch", description: "NWS forecast plus recent reporting: SF flood risk, hotspots and flood prep actions (sandbags etc).",
    input_schema: { type: "object", properties: {} } },
  { name: "power_outages", label: "Power outages", description: "Current or recent PG&E power outages in SF, optionally near an area.",
    input_schema: { type: "object", properties: { area: { type: "string" } } } },
  { name: "home_risk_briefing", label: "Home risk briefing", description: "Hazards (quake, liquefaction, tsunami, flood, heat) for an SF address or neighborhood, a go-bag checklist and nearest shelters/help with map points.",
    input_schema: { type: "object", properties: { address: { type: "string" } }, required: ["address"] } },
  { name: "check_rumor", label: "Rumor or real", description: "Fact-check a claim the user heard against official sources and news. Returns a verdict with evidence.",
    input_schema: { type: "object", properties: { claim: { type: "string" } }, required: ["claim"] } },
  { name: "check_on_person", label: "Check on someone", description: "Check conditions near a loved one's SF address given their needs; returns status, a checklist, help services and a ready-to-send SMS.",
    input_schema: { type: "object", properties: { name: { type: "string" }, address: { type: "string" }, needs: { type: "string" } }, required: ["name", "address"] } },
  { name: "aftermath_help", label: "Aftermath help finder", description: "Programs and aid someone may qualify for after a disaster (FEMA, SF programs, renters, lost wages) with how to apply.",
    input_schema: { type: "object", properties: { situation: { type: "string" } }, required: ["situation"] } },
];
const LABEL = Object.fromEntries(TOOLS.map((t) => [t.name, t.label]));

async function runTool(name, input, ctx) {
  const lang = ctx.lang;
  switch (name) {
    case "quakes_and_tides": {
      const c = await getConditions();
      const pt = (t) => new Date(t).toLocaleString("en-US", { timeZone: "America/Los_Angeles", weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
      const fx = (q) => q && { ...q, time: pt(q.time) };
      return {
        quakes: c.quakes?.error ? c.quakes : { ...c.quakes, latest: (c.quakes?.latest || []).map(fx), largest: fx(c.quakes?.largest), source: "https://earthquake.usgs.gov" },
        tides: c.tides?.error ? c.tides : { predictions: (c.tides?.predictions || []).map((p) => ({ ...p, time: pt(p.time) })), source: "https://tidesandcurrents.noaa.gov/stationhome.html?id=9414290" },
      };
    }
    case "karl_memory": return recall({ area: input.area || ctx.area, owner: ctx.owner });
    case "tavily_search": {
      const r = await tavilySearch(input.query, { topic: input.topic || "general", ...(input.time_range ? { time_range: input.time_range } : {}), max_results: 6 });
      return { answer: r.answer, results: (r.results || []).map((x) => ({ title: x.title, url: x.url, content: (x.content || "").slice(0, 500), date: x.published_date })) };
    }
    case "tavily_extract": {
      const r = await tavilyExtract((input.urls || []).slice(0, 3));
      return (r.results || []).map((x) => ({ url: x.url, content: (x.raw_content || "").slice(0, 3500) }));
    }
    case "tavily_research": {
      const r = await tavilyResearch(input.question);
      return { status: r.status, report: (r.content || r.report || JSON.stringify(r)).slice(0, 6000), sources: r.sources };
    }
    case "sf_live_alerts": return get(alertsGET, `/api/alerts?lang=${encodeURIComponent(lang)}`);
    case "flood_outlook": return get(floodGET, `/api/flood?lang=${encodeURIComponent(lang)}`);
    case "power_outages": return post(powerPOST, "/api/power", { lang, area: input.area || "" });
    case "home_risk_briefing": return post(briefingPOST, "/api/briefing", { address: input.address, lang });
    case "check_rumor": return post(rumorPOST, "/api/rumor", { claim: input.claim, lang });
    case "check_on_person": return post(checkonPOST, "/api/checkon", { ...input, lang });
    case "aftermath_help": return post(aftermathPOST, "/api/aftermath", { situation: input.situation, lang });
    default: return { error: "unknown tool" };
  }
}

const plural = (n, one, many = one + "s") => `${n} ${n === 1 ? one : many}`;

function summarize(name, r) {
  if (!r) return "no result";
  if (r.error) return "couldn't check";
  if (name === "tavily_search") return plural((r.results || []).length, "result");
  if (name === "quakes_and_tides") return `${r.quakes?.error ? "quakes unavailable" : `${plural(r.quakes?.count ?? 0, "quake")} in 7 days${r.quakes?.largest ? `, largest M${r.quakes.largest.mag}` : ""}`} · ${r.tides?.error ? "tides unavailable" : plural(r.tides?.predictions?.length || 0, "tide time")}`;
  if (name === "karl_memory") return `${plural(r.yourPastQuestions?.length || 0, "past question")} · ${plural(r.pastRiskBriefingsForArea?.length || 0, "past briefing")} nearby · ${plural(r.neighborsRecentlyAsked?.length || 0, "neighbor question")} · ${plural(r.streetHistory?.sources?.length || 0, "history source")}`;
  if (name === "tavily_extract") return `read ${plural(r.length, "page")}`;
  return r.headline || r.verdict || r.status || r.risk || (r.summary || "").slice(0, 90) || "done";
}

// One streamed Claude turn. Emits text deltas, returns the assistant content blocks + stop reason.
async function claudeTurn(system, messages, onText) {
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "content-type": "application/json", "x-api-key": process.env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01" },
    body: JSON.stringify({ model: MODEL, max_tokens: 1400, system, tools: TOOLS.map(({ label, ...t }) => t), messages, stream: true }),
  });
  if (!res.ok) throw new Error(`Claude ${res.status}: ${await res.text()}`);
  const blocks = [];
  let stop = null, buf = "";
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let i;
    while ((i = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, i).trim();
      buf = buf.slice(i + 1);
      if (!line.startsWith("data:")) continue;
      let ev;
      try { ev = JSON.parse(line.slice(5)); } catch { continue; }
      if (ev.type === "content_block_start") {
        const b = { ...ev.content_block };
        if (b.type === "tool_use") b._json = "";
        blocks[ev.index] = b;
      } else if (ev.type === "content_block_delta") {
        const b = blocks[ev.index];
        if (ev.delta.type === "text_delta") { b.text = (b.text || "") + ev.delta.text; onText(ev.delta.text); }
        else if (ev.delta.type === "input_json_delta") b._json += ev.delta.partial_json;
        else if (ev.delta.type === "thinking_delta") b.thinking = (b.thinking || "") + ev.delta.thinking;
        else if (ev.delta.type === "signature_delta") b.signature = (b.signature || "") + ev.delta.signature;
      } else if (ev.type === "content_block_stop") {
        const b = blocks[ev.index];
        if (b?.type === "tool_use") { try { b.input = b._json ? JSON.parse(b._json) : {}; } catch { b.input = {}; } delete b._json; }
      } else if (ev.type === "message_delta") stop = ev.delta.stop_reason;
      else if (ev.type === "error") throw new Error(ev.error?.message || "stream error");
    }
  }
  return { blocks: blocks.filter(Boolean).filter((b) => (b.type !== "text" || b.text) && (b.type !== "thinking" || (b.thinking && b.signature))), stop };
}

export async function POST(req) {
  const { question, history = [], profile = {}, people = [], simulatedAlert = null, owner = "", demo = false } = await req.json();
  const area = profile.address || profile.neighborhood || "";
  const lang = profile.language || "English";
  const now = new Date().toLocaleString("en-US", { timeZone: "America/Los_Angeles", dateStyle: "full", timeStyle: "short" });
  const system = `You are Karl, a calm, warm San Francisco disaster sidekick ("Prepared before. Helped after."). It is ${now} in SF.
You answer one person's question by planning, then calling your tools to get live, sourced facts, then writing ONE short personalized answer.

THE PERSON (personalize everything to this):
- Name: ${profile.name || "unknown"}
- Home: ${profile.address || "not given"}${profile.neighborhood ? ` (${profile.neighborhood})` : ""}
- Language: ${lang}
- Needs / household: ${profile.needs || "not given"}
- Communities: ${profile.communities || "none"}
- Subscribed alert types: ${(profile.subs || []).join(", ") || "none"} (lead with these hazards when relevant)
- Their people: ${people.length ? people.map((p) => `${p.name} at ${p.address}${p.needs ? ` (${p.needs})` : ""}`).join("; ") : "none saved"}

${simulatedAlert ? `DEMO DRILL: a SIMULATED alert is active in the app (not real): ${JSON.stringify(simulatedAlert).slice(0, 1500)}
Treat it as the current situation for this drill and plan around it, but label it "DEMO" when you mention it. Still use tools for real resources (shelters, sandbags, services, the person's home risks, checking on their people).

` : ""}HOW TO WORK:
- This is a chat. For greetings, thanks, follow-ups you can answer from the conversation, or general prep advice, reply right away WITHOUT tools, in 1-4 sentences.
- Before your first tool call, write one short sentence of plan (e.g. "Checking live alerts and flood risk near your home in the Marina.").
- Call several tools in the SAME turn when they are independent; they run in parallel. Aim for 2-5 tool calls total, at most 3 rounds.
- Use the person's home address/neighborhood and needs as tool inputs without asking them for it again.
- Karl has memory: call karl_memory in your FIRST round (alongside other tools) and weave in what's relevant, e.g. "Last time you asked about…", "Neighbors in the Marina have been asking about…", "In the Jan 2023 storms, streets near you flooded (source)". Only cite street history the sources support.
- Prefer the Karl tools for SF alerts/flood/power/home risk/rumors/people/aftermath; use tavily_search + tavily_extract for anything else. Avoid tavily_research unless truly needed (slow).
- Only state facts the tools returned. Cite sources inline as markdown links. If nothing current is reported, say so plainly.
- The alert level from sf_live_alerts is set by official rules: report it as given, and never treat its "news" items as alerts.
- If sf_live_alerts fails or returns nwsUnavailable, say National Weather Service alerts couldn't be checked and link https://www.weather.gov/mtr/. Never tell them it is all clear.

ANSWER FORMAT (for tool-backed answers; markdown, under ~170 words, in ${lang}):
- Start with a bold one-line bottom line for THIS person: the action first, then the reason.
- Then "**Do now**" (numbered, max 4 concrete steps), then "**Why**" (2-3 short bullets tied to their home and needs), then sources.
- If someone in their circle may be affected, say who and suggest checking on them.
- If there is immediate danger to life, the first line tells them to call 911.`;

  const msgs = [...history.slice(-6).map((m) => ({ role: m.role, content: m.content })), { role: "user", content: question }];

  const stream = new ReadableStream({
    async start(controller) {
      const send = (o) => controller.enqueue(new TextEncoder().encode(JSON.stringify(o) + "\n"));
      const ctx = { lang, area, owner: simulatedAlert ? "" : owner };
      let finalText = "";
      let n = 0;
      try {
        for (let round = 0; round < 4; round++) {
          const last = round === 3;
          const { blocks, stop } = await claudeTurn(
            last ? system + "\n\nYou have no more tool budget: write the final answer now." : system,
            msgs,
            (d) => { finalText += d; send({ t: "text", d }); }
          );
          msgs.push({ role: "assistant", content: blocks });
          if (stop === "tool_use") finalText = "";
          const uses = blocks.filter((b) => b.type === "tool_use");
          if (stop !== "tool_use" || !uses.length) break;
          send({ t: "round", round: round + 1, count: uses.length });
          const results = await Promise.all(
            uses.map(async (u) => {
              const id = ++n, t0 = Date.now();
              send({ t: "step", id, tool: u.name, label: LABEL[u.name] || u.name, input: u.input });
              let out;
              try { out = await Promise.race([runTool(u.name, u.input, ctx), new Promise((_, rej) => setTimeout(() => rej(new Error("timed out, answer without it")), TOOL_TIMEOUT_MS))]); } catch (e) {
                console.error("ask tool", u.name, e.message);
                out = { error: "This check didn't finish. Answer without it and say what couldn't be checked." };
              }
              send({ t: "step_done", id, ms: Date.now() - t0, summary: summarize(u.name, out), ok: !out?.error, data: u.name === "check_on_person" || u.name === "home_risk_briefing" ? { home: out?.home, places: out?.places } : undefined });
              return { type: "tool_result", tool_use_id: u.id, content: JSON.stringify(out).slice(0, 9000) };
            })
          );
          msgs.push({ role: "user", content: results });
        }
        send({ t: "done", steps: n });
        if (!simulatedAlert && !demo) await remember({ area, owner, q: question, a: finalText });
      } catch (e) {
        console.error("ask:", e);
        send({ t: "error", error: "Karl couldn't finish that answer. Please ask again in a moment." });
      }
      controller.close();
    },
  });
  return new Response(stream, { headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store", "X-Accel-Buffering": "no" } });
}
