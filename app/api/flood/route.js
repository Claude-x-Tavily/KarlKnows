import { cachedRoute } from "@/lib/cache";
import { searchAndExtract, sourcesBlock } from "@/lib/tavily";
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
    const [fc, web] = await Promise.all([
      forecast(),
      searchAndExtract("San Francisco flooding flood watch storm sandbags king tide this week", { topic: "news", time_range: "week" }, 2),
    ]);
    if (!hasClaude()) return Response.json({ today: activeFacts().filter((f) => f.today), forecast: fc, outlook: web.search.answer, sources: web.search.results });
    const out = await askClaudeJSON(
      `You are Karl's flood desk for San Francisco. Combine the official NWS forecast with recent reporting to give a calm flood outlook. Only state what sources support. ${langLine(lang)}`,
      `NWS FORECAST (next periods): ${JSON.stringify(fc)}\n\nVERIFIED LOCAL FACTS (trust these, cite their URLs):\n${factsBlock()}\n\nRECENT REPORTING:\n${sourcesBlock(web.search, web.extracted)}\n\nReturn JSON: {"risk":"low|moderate|high","headline":"one line","outlook":"2-3 sentences","hotspots":[{"area":"SF neighborhood or street","why":"","source":"url"}],"actions":["max 5 concrete flood-prep steps, e.g. SF Public Works free sandbags"],"sources":[{"title":"","url":""}]}`
    );
    return Response.json({ ...out, forecast: fc, today: activeFacts().filter((f) => f.today) });
  } catch (e) {
    return Response.json({ error: String(e.message || e) }, { status: 500 });
  }
}

export const GET = cachedRoute(rawGET, { method: "GET", ttl: 900, cdnMaxAge: 600 });
