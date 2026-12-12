import { cached, cdn, fail, hashKey, NO_STORE } from "@/lib/cache";
import { tavilySearch } from "@/lib/tavily";
import { getConditions } from "@/lib/conditions";
import { assess } from "@/lib/severity";
import { askClaudeJSON, hasClaude, langLine } from "@/lib/claude";

export const maxDuration = 60;

// The level comes from lib/severity.js (rules over NWS, USGS and NOAA data). The AI only writes text about
// those hazards. News goes in its own list and never changes the level.
//   POST {lang, area, needs}   |   GET ?lang&area

// Official data is free and decides the level, so it is at most a minute old. A failure is never remembered.
const FACTS_MS = 60e3;
const memo = {};
async function recent(name, fn, ok) {
  const hit = memo[name];
  if (hit && Date.now() - hit.at < FACTS_MS) return hit;
  const next = { v: await fn(), at: Date.now() };
  if (ok(next.v)) memo[name] = next;
  return next;
}

// null means NWS couldn't be checked, which is not the same as an empty list.
async function nwsAlerts() {
  try {
    const res = await fetch("https://api.weather.gov/alerts/active?point=37.7749,-122.4194", {
      headers: { "User-Agent": "KarlKnows-hackathon-demo/0.1", Accept: "application/geo+json" },
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) throw new Error("NWS " + res.status);
    const j = await res.json();
    if (!Array.isArray(j.features)) throw new Error("NWS response had no alert list");
    return j.features.map((f) => {
      const p = f.properties || {};
      return {
        event: p.event, headline: p.headline, severity: p.severity, status: p.status, messageType: p.messageType,
        ends: p.ends, expires: p.expires, description: (p.description || "").slice(0, 600),
      };
    });
  } catch (e) {
    console.error("nws unavailable:", e.message);
    return null;
  }
}

// Public news search, shared by everyone.
const getNews = () =>
  cached("alerts-news", 300, async () => {
    try {
      return await tavilySearch(
        "San Francisco emergency OR outage OR closure OR evacuation OR air quality OR fire OR flood today",
        { topic: "news", time_range: "day", max_results: 8, include_images: true, include_image_descriptions: true }
      );
    } catch (e) {
      console.error("alerts news:", e.message);
      return { degraded: true, results: [] };
    }
  });

// Fixed wording for when there is nothing to summarize, so news can't slip into the headline.
const WORDS = {
  English: ["No active weather, quake or tide alerts for San Francisco.", "No active National Weather Service alerts for San Francisco.", "Couldn't check National Weather Service alerts; see weather.gov."],
  "Español": ["No hay alertas activas de clima, sismos o mareas en San Francisco.", "No hay alertas activas del Servicio Meteorológico Nacional en San Francisco.", "No se pudieron consultar las alertas del Servicio Meteorológico Nacional; visite weather.gov."],
  "中文": ["旧金山目前没有天气、地震或潮汐警报。", "旧金山目前没有美国国家气象局警报。", "无法查询美国国家气象局警报；请查看 weather.gov。"],
  Tagalog: ["Walang aktibong babala sa panahon, lindol o taas ng tubig para sa San Francisco.", "Walang aktibong babala ang National Weather Service para sa San Francisco.", "Hindi nasuri ang mga babala ng National Weather Service; tingnan ang weather.gov."],
  "Tiếng Việt": ["Hiện không có cảnh báo thời tiết, động đất hay thủy triều cho San Francisco.", "Hiện không có cảnh báo của Cơ quan Thời tiết Quốc gia cho San Francisco.", "Không kiểm tra được cảnh báo của Cơ quan Thời tiết Quốc gia; hãy xem weather.gov."],
  "Русский": ["Сейчас нет предупреждений о погоде, землетрясениях или приливах для Сан-Франциско.", "Сейчас нет предупреждений Национальной метеослужбы для Сан-Франциско.", "Не удалось проверить предупреждения Национальной метеослужбы; см. weather.gov."],
};

const str = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");

async function writeText({ lang, area, needs, status, hazards, nws, items }) {
  const personal = area || needs;
  const sys = `You are Karl, a calm San Francisco emergency alert desk. You write short summary text only. The alert level and the list of hazards are already decided from official data: never change them, add to them, or present news as a hazard or a warning. "headline", "digest"${personal ? ', "forYou"' : ""} and "hazards" are about the listed hazards only, never about news. ${personal ? `The reader lives in ${area || "San Francisco"}${needs ? " and their needs are: " + needs : ""}. "forYou" is one short sentence on what the listed hazards mean for them (or that no listed hazard affects them).` : ""} "news" keeps only items about San Francisco or the Bay Area from the last day, most useful first. ${langLine(lang)}`;
  const user = `ALERT LEVEL: ${status}
HAZARDS:
${JSON.stringify(hazards.map((h, i) => ({ i, title: h.title, what: h.what, action: h.action, severity: h.severity })))}
NWS DETAILS:
${nws ? JSON.stringify(nws.map((a) => ({ event: a.event, headline: a.headline, description: a.description }))) : "UNAVAILABLE: weather.gov could not be checked. This is NOT an empty list."}
NEWS (last 24h):
${JSON.stringify(items.map((x, i) => ({ i, title: x.title, content: (x.content || "").slice(0, 400), date: x.date })))}

Return JSON: {"headline":"one line","digest":"at most 2 short sentences"${personal ? ',"forYou":""' : ""},"hazards":[{"i":0,"what":"one sentence","action":"what to do"}],"news":[{"i":0,"title":"","what":"one sentence"}]} (at most 5 news items)`;
  try {
    return await askClaudeJSON(sys, user, 2000);
  } catch (e) {
    console.error("alerts text:", e.message);
    return { degraded: true };
  }
}

async function respond({ lang, area, needs }, shared) {
  try {
    const [official, cond, news] = await Promise.all([
      recent("nws", nwsAlerts, (v) => v !== null),
      recent("conditions", () => getConditions().catch(() => null), (v) => v && !v.quakes?.error && !v.tides?.error),
      getNews().catch(() => ({ results: [] })),
    ]);
    const asOf = Math.min(official.at, cond.v?.fetchedAt || cond.at);
    const nws = official.v;
    const { status, statusReason, hazards, missing } = assess({ nws, cond: cond.v });
    const nwsList = (nws || []).filter((a) => a.status !== "Test" && a.messageType !== "Cancel" && !(Date.parse(a.ends || a.expires) <= Date.now()));
    const items = (news.results || []).map((r) => ({ title: r.title, url: r.url, content: r.content, date: r.published_date }));
    const images = (news.images || []).filter((i) => i?.url).slice(0, 4).map((i) => ({ url: i.url, description: i.description || "" }));

    let text = {};
    if (hasClaude() && (hazards.length || items.length || area || needs)) {
      const input = { lang, area, needs, status, hazards, nws: nws && nwsList, items };
      const key = "alerts-text:" + hashKey({ lang, area, needs, status, hazards, checked: !!nws, news: items.map((x) => x.url) });
      text = await cached(key, 600, () => writeText(input));
    }

    const [quiet, quietNws, unchecked] = WORDS[lang] || WORDS.English;
    const fromText = new Map((text.hazards || []).map((h) => [h.i, h]));
    const alerts = hazards.map((h, i) => ({ ...h, what: str(fromText.get(i)?.what, 300) || h.what, action: str(fromText.get(i)?.action, 300) || h.action }));
    const newsList = (text.news
      ? text.news.filter((n) => items[n.i]).map((n) => ({ title: str(n.title, 200) || items[n.i].title, what: str(n.what, 300), source: items[n.i].url }))
      : items.map((x) => ({ title: x.title, what: (x.content || "").slice(0, 200), source: x.url }))
    ).slice(0, 5);

    let headline = hazards.length ? str(text.headline, 240) || alerts[0].title : missing.length ? quietNws : quiet;
    if (!nws) headline = hazards.length ? `${unchecked} ${headline}` : unchecked;
    const urgent = status === "warning" || status === "emergency";

    const out = {
      status,
      statusReason,
      headline,
      digest: hazards.length ? str(text.digest, 400) : "",
      // Without NWS, "nothing affects you" could be false.
      forYou: (area || needs) && (nws || urgent) ? str(text.forYou, 300) || undefined : undefined,
      alerts,
      news: newsList,
      nws: nwsList.map((a) => ({ event: a.event, headline: a.headline })),
      nwsUnavailable: !nws,
      images,
      tavily: [{ api: "search", what: "news from the last 24 hours, with photos", n: items.length }],
      fallback: !hasClaude() || !!text.degraded || undefined,
      asOf,
    };
    return Response.json(out, { headers: shared && nws && !missing.length && !text.degraded ? cdn(60) : NO_STORE });
  } catch (e) {
    return fail(e, "Karl couldn't check alerts just now. Please try again, or see weather.gov.");
  }
}

export async function GET(req) {
  const p = new URL(req.url).searchParams;
  const area = str(p.get("area"), 200);
  return respond({ lang: str(p.get("lang"), 30) || "English", area, needs: "" }, !area);
}

export async function POST(req) {
  const b = (await req.json().catch(() => null)) || {};
  return respond({ lang: str(b.lang, 30) || "English", area: str(b.area, 200), needs: str(b.needs, 500) }, false);
}
