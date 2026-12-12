import { cachedRoute, getFromBody } from "@/lib/cache";
import { searchAndExtract, sourcesBlock } from "@/lib/tavily";
import { factsBlock } from "@/lib/sfFacts";
import { dbInsert } from "@/lib/db";
import { askClaudeJSON, hasClaude, langLine } from "@/lib/claude";

export const maxDuration = 60;

async function rawPOST(req) {
  const { claim, lang } = await req.json();
  try {
    const { search, extracted } = await searchAndExtract(
      `San Francisco ${claim}`,
      { search_depth: "advanced", time_range: "week" },
      3
    );
    if (!hasClaude())
      return Response.json({ demo: true, verdict: "unverified", explanation: search.answer, sources: search.results });
    const sys = `You are Karl's rumor-vs-reality checker for San Francisco. Judge the claim ONLY against the sources. Prefer official sources (sf.gov, sfdem.org, SF72, NWS, PG&E, BART, SFMTA, Caltrans, CHP). Today is ${new Date().toDateString()}. If the claim describes "right now" but the only evidence is from days or weeks ago and the situation has ended, say "outdated" and give the date of the evidence. If sources don't clearly settle it, say "unverified". ${langLine(lang)}`;
    const out = await askClaudeJSON(
      sys,
      `CLAIM: "${claim}"\n\nVERIFIED LOCAL FACTS:\n${factsBlock()}\n\nSOURCES:\n${sourcesBlock(search, extracted)}\n\nReturn JSON: {"verdict":"confirmed|false|outdated|unverified|partly-true","explanation":"2-3 sentences","whatToDo":"one sentence","evidence":[{"quote":"short quote","url":"","official":true}]}`
    );
    await dbInsert("rumor_checks", { claim, verdict: out.verdict, explanation: out.explanation, evidence: out.evidence });
    return Response.json(out);
  } catch (e) {
    console.error(e);
    return Response.json({ error: String(e.message || e) }, { status: 500 });
  }
}

export const POST = cachedRoute(rawPOST, { method: "POST", ttl: 600, cdnMaxAge: 0 });
export const GET = getFromBody(POST);
