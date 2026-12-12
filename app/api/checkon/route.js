import { cachedRoute, getFromBody } from "@/lib/cache";
import { searchAndExtract, sourcesBlock } from "@/lib/tavily";
import { askClaudeJSON, hasClaude, langLine } from "@/lib/claude";
import { geocode } from "@/lib/geo";

export const maxDuration = 60;

async function rawPOST(req) {
  const { name, address, needs, lang } = await req.json();
  try {
    const [web, home] = await Promise.all([
      searchAndExtract(
        `San Francisco ${address} current emergency alerts outage flooding and services for ${needs || "older adults"} (DAS, wellness check, paratransit, cooling center)`,
        { search_depth: "advanced", time_range: "week" },
        3
      ),
      geocode(address),
    ]);
    if (!hasClaude()) return Response.json({ home, summary: web.search.answer, sources: web.search.results });
    const out = await askClaudeJSON(
      `You are Karl helping someone check on a loved one in San Francisco. Use only the sources for facts about current conditions and services. Warm, practical, short. ${langLine(lang)}`,
      `PERSON: ${name || "Mom"}; ADDRESS: ${address}; NEEDS: ${needs || "not specified"}\n\nSOURCES:\n${sourcesBlock(web.search, web.extracted)}\n\nReturn JSON: {"status":"ok|watch|act-now","summary":"what's happening near them, 2 sentences","checklist":["max 5 things to confirm with them, tailored to their needs"],"help":[{"name":"service","how":"how to reach it","source":"url"}],"message":"a short friendly SMS to send them (under 300 chars), in ${lang || "English"}"}`
    );
    return Response.json({ ...out, home });
  } catch (e) {
    return Response.json({ error: String(e.message || e) }, { status: 500 });
  }
}

export const POST = cachedRoute(rawPOST, { method: "POST", ttl: 900, cdnMaxAge: 0 });
export const GET = getFromBody(POST);
