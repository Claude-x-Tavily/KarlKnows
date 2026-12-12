import { cachedRoute, getFromBody } from "@/lib/cache";
import { tavilyResearch, searchAndExtract, sourcesBlock } from "@/lib/tavily";
import { askClaudeJSON, hasClaude, langLine } from "@/lib/claude";

export const maxDuration = 60;

async function rawPOST(req) {
  const { situation, lang } = await req.json();
  try {
    const { search, extracted } = await searchAndExtract(
      `San Francisco disaster assistance ${situation} FEMA SBA CalFresh D-SNAP SF programs eligibility apply`,
      { search_depth: "advanced" },
      3
    );
    if (!hasClaude()) return Response.json({ fallback: true, summary: search.answer, sources: search.results });
    const sys = `You are Karl's aftermath navigator for San Francisco residents. From the sources only, list the help this person likely qualifies for, with concrete next steps. Never invent phone numbers or URLs. ${langLine(lang)}`;
    const out = await askClaudeJSON(
      sys,
      `SITUATION: ${situation}\n\nSOURCES:\n${sourcesBlock(search, extracted)}\n\nReturn JSON: {"summary":"","programs":[{"name":"","whoQualifies":"","howToApply":"","source":"url"}],"firstThreeSteps":["",""]}`
    );
    return Response.json(out);
  } catch (e) {
    console.error(e);
    return Response.json({ error: String(e.message || e) }, { status: 500 });
  }
}

export const POST = cachedRoute(rawPOST, { method: "POST", ttl: 3600, cdnMaxAge: 0 });
export const GET = getFromBody(POST);
