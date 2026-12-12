import { cachedRoute, getFromBody } from "@/lib/cache";
import { searchAndExtract, sourcesBlock, tavilySearch } from "@/lib/tavily";
import { askClaudeJSON, hasClaude, langLine } from "@/lib/claude";
import { dbInsert } from "@/lib/db";
import { geocode } from "@/lib/geo";

export const maxDuration = 60;

async function rawPOST(req) {
  const { address, lang } = await req.json();
  const where = address || "San Francisco";
  try {
    const [hazards, shelters] = await Promise.all([
      searchAndExtract(
        `${where} San Francisco earthquake liquefaction tsunami flood heat hazard zone emergency preparedness`,
        { search_depth: "advanced" },
        2
      ),
      searchAndExtract(
        `San Francisco emergency shelter cooling center resilience hub near ${where}`,
        {},
        2
      ),
    ]);
    const home = await geocode(where);

    if (!hasClaude()) {
      return Response.json({
        demo: true,
        home,
        summary: hazards.search.answer || "",
        hazards: [],
        checklist: [],
        places: [],
        checkOn: [],
        sources: (hazards.search.results || []).concat(shelters.search.results || []).map((r) => ({ title: r.title, url: r.url })),
      });
    }

    const sys = `You are Karl, a calm San Francisco disaster-preparedness sidekick. Build a personal readiness plan for the user's location using ONLY the numbered sources provided. Cite sources by their URL. Never invent facts, places or phone numbers. ${langLine(lang)}`;
    const user = `Location: ${where}

HAZARD SOURCES:
${sourcesBlock(hazards.search, hazards.extracted)}

SHELTER / HELP SOURCES:
${sourcesBlock(shelters.search, shelters.extracted)}

Include 3-6 places (shelters, resilience hubs, cooling centers, hospitals, fire stations) near the location; you may add widely known official SF facilities with their real street address. Keep every string under 200 characters.

Return JSON:
{
 "summary": "2-3 sentence plain-language overview of this location's main risks",
 "hazards": [{"name":"","level":"high|medium|low","why":"","source":"url"}],
 "checklist": ["short actionable supply/prep items, max 8"],
 "places": [{"name":"","address":"full SF street address","type":"shelter|cooling|hospital|info","source":"url"}],
 "checkOn": ["who to check on and how, max 3"],
 "sources": [{"title":"","url":""}]
}`;
    const plan = await askClaudeJSON(sys, user);
    const places = await Promise.all(
      (plan.places || []).slice(0, 6).map(async (p) => ({
        ...p,
        geo: p.address ? await geocode(p.address) : await geocode(p.name),
      }))
    );
    await dbInsert("plans", { address: where, lang, plan: { ...plan, places } });
    return Response.json({ ...plan, places, home });
  } catch (e) {
    console.error(e);
    return Response.json({ error: String(e.message || e) }, { status: 500 });
  }
}

export const POST = cachedRoute(rawPOST, { method: "POST", ttl: 3600, cdnMaxAge: 0 });
export const GET = getFromBody(POST);
