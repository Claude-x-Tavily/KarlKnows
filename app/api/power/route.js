import { cachedRoute, fail } from "@/lib/cache";
import { searchAndExtract, sourcesBlock } from "@/lib/tavily";
import { askClaudeJSON, hasClaude, langLine } from "@/lib/claude";

export const maxDuration = 60;

// GET ?lang&area, or POST {lang, area} so a typed neighborhood stays out of the URL.
async function raw(req) {
  const p = req.method === "POST" ? await req.json() : Object.fromEntries(new URL(req.url).searchParams);
  const lang = p.lang || "English";
  const area = String(p.area || "").slice(0, 120);
  try {
    const web = await searchAndExtract(
      `PG&E power outage San Francisco ${area} today customers restoration`,
      { topic: "news", time_range: "week", search_depth: "advanced", exclude_domains: ["facebook.com", "instagram.com"] },
      3
    );
    if (!hasClaude()) return Response.json({ summary: web.search.answer, sources: web.search.results });
    const out = await askClaudeJSON(
      `You are Karl's power watcher for San Francisco. From the sources, report current or recent PG&E outages in SF${area ? " near " + area : ""}. The time now is ${new Date().toISOString()}. List an outage only if a source dates it within the last 24 hours and it is in San Francisco; otherwise leave it out and say no current outages were found. A customer count must say what area it covers: never present a PG&E-wide or Bay Area number as a San Francisco number, and do not give a citywide total. ${langLine(lang)}`,
      `SOURCES:\n${sourcesBlock(web.search, web.extracted)}\n\nReturn JSON: {"status":"normal|outages|major","headline":"one line","outages":[{"area":"","customers":"number or unknown","when":"","date":"ISO 8601 date and time from the source, or empty","cause":"","eta":"restoration estimate or unknown","source":"url"}],"tips":["max 4 short tips, each starting with what to do: medical devices, fridge food safety, PG&E outage map https://pgealerts.alerts.pge.com/outagecenter/, report outage 1-800-743-5002"]}`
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
    return fail(e);
  }
}

export const GET = cachedRoute(raw, { ttl: 600, cdnMaxAge: 300 });
export const POST = cachedRoute(raw, { ttl: 600 });
