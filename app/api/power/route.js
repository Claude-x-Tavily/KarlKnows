import { cachedRoute } from "@/lib/cache";
import { searchAndExtract, sourcesBlock } from "@/lib/tavily";
import { askClaudeJSON, hasClaude, langLine } from "@/lib/claude";

export const maxDuration = 60;

async function rawGET(req) {
  const url = new URL(req.url);
  const lang = url.searchParams.get("lang") || "English";
  const area = url.searchParams.get("area") || "";
  try {
    const web = await searchAndExtract(
      `PG&E power outage San Francisco ${area} today customers restoration`,
      { topic: "news", time_range: "week", search_depth: "advanced" },
      3
    );
    if (!hasClaude()) return Response.json({ summary: web.search.answer, sources: web.search.results });
    const out = await askClaudeJSON(
      `You are Karl's power watcher for San Francisco. From the sources, report current or recent PG&E outages in SF${area ? " near " + area : ""}. Be precise about dates; say clearly if nothing current is reported. ${langLine(lang)}`,
      `SOURCES:\n${sourcesBlock(web.search, web.extracted)}\n\nReturn JSON: {"status":"normal|outages|major","headline":"one line","outages":[{"area":"","customers":"number or unknown","when":"","cause":"","eta":"restoration estimate or unknown","source":"url"}],"tips":["max 4 tips: medical devices, fridge food safety, PG&E outage map https://pgealerts.alerts.pge.com/outagecenter/, report outage 1-800-743-5002"]}`
    );
    return Response.json(out);
  } catch (e) {
    return Response.json({ error: String(e.message || e) }, { status: 500 });
  }
}

export const GET = cachedRoute(rawGET, { method: "GET", ttl: 600, cdnMaxAge: 300 });
