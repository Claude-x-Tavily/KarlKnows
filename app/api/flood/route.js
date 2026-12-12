import { cachedRoute } from "@/lib/cache";
import { searchAndExtract, sourcesBlock, tavilySearch } from "@/lib/tavily";
import { factsBlock, activeFacts } from "@/lib/sfFacts";
import { askClaudeJSON, hasClaude, langLine } from "@/lib/claude";

export const maxDuration = 60;
const UA = { "User-Agent": "KarlKnows-hackathon-demo/0.1", Accept: "application/geo+json" };

async function forecast() {
  try {
    const r = await fetch("https://api.weather.gov/gridpoints/MTR/85,105/forecast", { headers: UA, cache: "no-store" });
    const j = await r.json();
    return (j.properties?.periods || []).slice(0, 8).map((p) => ({
      name: p.name, temp: p.temperature, unit: p.temperatureUnit, short: p.shortForecast,
      rain: p.probabilityOfPrecipitation?.value ?? 0, wind: p.windSpeed, icon: p.icon,
    }));
  } catch { return []; }
}

async function rawGET(req) {
  const lang = new URL(req.url).searchParams.get("lang") || "English";
  try {
    const [fc, official, web] = await Promise.all([
      forecast(),
      tavilySearch("San Francisco free sandbags distribution location hours this week storm preparedness", {
        include_domains: ["sfpublicworks.org", "sf.gov", "sfdem.org", "sfpuc.gov", "sf72.org"], max_results: 5, search_depth: "advanced", include_raw_content: false,
      }).catch(() => ({ results: [] })),
      searchAndExtract("San Francisco flooding flood watch storm sandbags king tide this week", { topic: "news", time_range: "week" }, 2),
    ]);
    if (!hasClaude()) return Response.json({ today: activeFacts().filter((f) => f.today), forecast: fc, outlook: web.search.answer, sources: web.search.results });
    const out = await askClaudeJSON(
      `You are Karl's flood desk for San Francisco. Combine the official NWS forecast with recent reporting to give a calm flood outlook. Only state what sources support. ${langLine(lang)}`,
      `NWS FORECAST (next periods): ${JSON.stringify(fc)}\n\nVERIFIED LOCAL FACTS (trust these, cite their URLs):\n${factsBlock()}\n\nOFFICIAL CITY PAGES (live):\n${(official.results || []).map((r, i) => `[O${i + 1}] ${r.title} (${r.url})\n${r.content}`).join("\n\n")}\n\nRECENT REPORTING:\n${sourcesBlock(web.search, web.extracted)}\n\nReturn JSON: {"risk":"low|moderate|high","headline":"one line","outlook":"2-3 sentences","hotspots":[{"area":"SF neighborhood or street","why":"","source":"url"}],"actions":["max 5 concrete flood-prep steps, e.g. SF Public Works free sandbags"],"sources":[{"title":"","url":""}],"today":[{"text":"time-sensitive action available TODAY (${new Date().toLocaleDateString("en-US", { timeZone: "America/Los_Angeles", weekday: "long", month: "long", day: "numeric" })}) per the official pages, e.g. a sandbag giveaway with place and hours; empty list if none is confirmed for today","url":"source url"}]}`
    );
    const live = (out.today || []).filter((t) => t?.text && t?.url);
    // Prefer what the official pages say today (live); fall back to cited facts that haven't expired.
    return Response.json({ ...out, forecast: fc, today: live.length ? live : activeFacts().filter((f) => f.today) });
  } catch (e) {
    return Response.json({ error: String(e.message || e) }, { status: 500 });
  }
}

export const GET = cachedRoute(rawGET, { method: "GET", ttl: 900, cdnMaxAge: 600 });
