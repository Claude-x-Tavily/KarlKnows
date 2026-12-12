import { cachedRoute } from "@/lib/cache";
import { tavilySearch } from "@/lib/tavily";
import { getConditions } from "@/lib/conditions";
import { escalate } from "@/lib/severity";
import { askClaudeJSON, hasClaude, langLine } from "@/lib/claude";

export const maxDuration = 60;

async function nwsAlerts() {
  try {
    const res = await fetch("https://api.weather.gov/alerts/active?point=37.7749,-122.4194", {
      headers: { "User-Agent": "KarlKnows-hackathon-demo/0.1", Accept: "application/geo+json" },
      cache: "no-store",
    });
    const j = await res.json();
    return (j.features || []).map((f) => ({
      headline: f.properties.headline,
      severity: f.properties.severity,
      event: f.properties.event,
      description: (f.properties.description || "").slice(0, 600),
      url: "https://www.weather.gov/mtr/",
    }));
  } catch (e) {
    return [];
  }
}

async function rawGET(req) {
  const sp = new URL(req.url).searchParams;
  const lang = sp.get("lang") || "English";
  const area = sp.get("area") || "";
  const needs = sp.get("needs") || "";
  const forYou = area || needs ? ` The reader lives in ${area || "San Francisco"}${needs ? " and their needs are: " + needs : ""}. Add "forYou": one short sentence on what today's situation means for them specifically (or that nothing affects them).` : "";
  try {
    const [nws, news, cond] = await Promise.all([
      nwsAlerts(),
      tavilySearch(
        "San Francisco emergency OR outage OR closure OR evacuation OR air quality OR fire OR flood today",
        { topic: "news", time_range: "day", max_results: 8, include_images: true, include_image_descriptions: true }
      ),
      getConditions().catch(() => null),
    ]);
    const images = (news.images || []).filter((i) => i?.url).slice(0, 4).map((i) => ({ url: i.url, description: i.description || "" }));
    const tavily = [{ api: "search", what: "news, last 24h, with images", n: (news.results || []).length }];
    const items = (news.results || []).map((r) => ({ title: r.title, url: r.url, content: r.content, date: r.published_date }));
    if (!hasClaude()) return Response.json({ fallback: true, nws, items, images, tavily, digest: news.answer || "" });

    const sys = `You are Karl, a San Francisco emergency alert desk. Summarize what's happening in SF right now from official NWS alerts and the last 24h of news. Only include items actually about San Francisco or the Bay Area. Be calm and precise.${forYou} ${langLine(lang)}`;
    const out = await askClaudeJSON(
      sys,
      `NWS ACTIVE ALERTS:\n${JSON.stringify(nws)}\n\nNEWS (last 24h):\n${JSON.stringify(items)}\n\nReturn JSON: {"status":"all-clear|advisory|warning|emergency","headline":"one line","alerts":[{"title":"","severity":"info|advisory|warning|emergency","what":"one sentence","action":"what to do","source":"url"}]${forYou ? ',"forYou":""' : ""}}`
    );
    // Live USGS quakes / NOAA king tides can only raise the level.
    return Response.json({ ...escalate(out, cond), nws, images, tavily });
  } catch (e) {
    console.error(e);
    return Response.json({ error: String(e.message || e) }, { status: 500 });
  }
}

export const GET = cachedRoute(rawGET, { method: "GET", ttl: 300, cdnMaxAge: 300 });
