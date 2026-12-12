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
      { topic: "news", time_range: "week", search_depth: "advanced", exclude_domains: ["facebook.com", "instagram.com"] },
      3
    );
    if (!hasClaude()) return Response.json({ summary: web.search.answer, sources: web.search.results });
    const out = await askClaudeJSON(
      `You are Karl's power watcher for San Francisco. From the sources, report current or recent PG&E outages in SF${area ? " near " + area : ""}. The time now is ${new Date().toISOString()}. List an outage only if a source dates it within the last 24 hours and it is in San Francisco; otherwise leave it out and say no current outages were found. ${langLine(lang)}`,
      `SOURCES:\n${sourcesBlock(web.search, web.extracted)}\n\nReturn JSON: {"status":"normal|outages|major","headline":"one line","outages":[{"area":"","customers":"number or unknown","when":"","date":"ISO 8601 date and time from the source, or empty","cause":"","eta":"restoration estimate or unknown","source":"url"}],"tips":["max 4 tips: medical devices, fridge food safety, PG&E outage map https://pgealerts.alerts.pge.com/outagecenter/, report outage 1-800-743-5002"]}`
    );
    // Enforce the 24-hour rule in code too, so an undated or old post never shows as a live outage.
    const found = out.outages || [];
    out.outages = found.filter((o) => {
      const age = Date.now() - Date.parse(o.date);
      return o.source && age > -36e5 && age < 864e5;
    });
    if (found.length && !out.outages.length) {
      out.status = "normal";
      out.headline = "No current SF outages found. Check the PG&E outage map to be sure.";
    }
    return Response.json(out);
  } catch (e) {
    return Response.json({ error: String(e.message || e) }, { status: 500 });
  }
}

export const GET = cachedRoute(rawGET, { method: "GET", ttl: 600, cdnMaxAge: 300 });
