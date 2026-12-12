import { cachedRoute, getFromBody } from "@/lib/cache";
import { searchAndExtract, sourcesBlock, tavilySearch, OFFICIAL, CROWD } from "@/lib/tavily";
import { factsBlock } from "@/lib/sfFacts";
import { dbInsert } from "@/lib/db";
import { askClaudeJSON, hasClaude, langLine } from "@/lib/claude";

export const maxDuration = 60;

async function rawPOST(req) {
  const { claim, lang } = await req.json();
  try {
    // This week's sources, plus the last 60 days of news so old events being reshared can be spotted.
    const since = new Date(Date.now() - 60 * 864e5).toISOString().slice(0, 10);
    const [{ search, extracted }, older, official, crowd] = await Promise.all([
      searchAndExtract(`San Francisco ${claim}`, { search_depth: "advanced", time_range: "week" }, 3),
      tavilySearch(`San Francisco ${claim}`, { topic: "news", start_date: since, max_results: 5 }).catch(() => ({ results: [] })),
      tavilySearch(`San Francisco ${claim}`, { include_domains: OFFICIAL, time_range: "week", max_results: 5 }).catch(() => ({ results: [] })),
      tavilySearch(`San Francisco ${claim}`, { include_domains: CROWD, time_range: "week", max_results: 6 }).catch(() => ({ results: [] })),
    ]);
    const via = [
      { api: "search", what: "open web, advanced depth, last week" },
      { api: "extract", what: "full text of top 3 pages" },
      { api: "search", what: `news, since ${since}` },
      { api: "search", what: `official domains only (${OFFICIAL.slice(0, 4).join(", ")}…)`, n: (official.results || []).length },
      { api: "search", what: `crowd domains only (${CROWD.slice(0, 3).join(", ")}…)`, n: (crowd.results || []).length },
    ];
    const pack = (r) => (r.results || []).map((x) => ({ title: x.title, url: x.url, snippet: (x.content || "").slice(0, 200) }));
    if (!hasClaude())
      return Response.json({ fallback: true, verdict: "unverified", explanation: search.answer, sources: search.results, tavily: via });
    const sys = `You are Karl's rumor-vs-reality checker for San Francisco. Judge the claim ONLY against the sources. Prefer official sources (sf.gov, sfdem.org, SF72, NWS, PG&E, BART, SFMTA, Caltrans, CHP). Today is ${new Date().toDateString()}. If the claim says something is happening now, but the only matching evidence (including the verified local facts) is about an earlier event, the verdict is "outdated": give the date of that event and say you cannot confirm current conditions. Use "unverified" only when no source describes the claimed event at all, past or present. Never say a place is safe. ${langLine(lang)}`;
    const out = await askClaudeJSON(
      sys,
      `CLAIM: "${claim}"\n\nVERIFIED LOCAL FACTS:\n${factsBlock()}\n\nSOURCES:\n${sourcesBlock(search, extracted)}\n\nOFFICIAL-ONLY SEARCH (${(official.results || []).length} hits):\n${sourcesBlock(official, [])}\n\nCROWD-ONLY SEARCH (reddit/x/nextdoor, unverified, ${(crowd.results || []).length} hits):\n${sourcesBlock(crowd, [])}\n\nEARLIER NEWS (last 60 days):\n${sourcesBlock(older, [])}\n\nReturn JSON: {"verdict":"confirmed|false|outdated|unverified|partly-true","explanation":"2-3 sentences","whatToDo":"one sentence","officialSays":"one sentence from the official-only search, or \"No official statement found\"","crowdSays":"one sentence on what people online claim, or \"Nothing found\"","crowdAgrees":true|false|null,"evidence":[{"quote":"short quote","url":"","official":true}]}`
    );
    await dbInsert("rumor_checks", { claim, verdict: out.verdict, explanation: out.explanation, evidence: out.evidence });
    return Response.json({ ...out, officialLinks: pack(official).slice(0, 3), crowdLinks: pack(crowd).slice(0, 3), tavily: via });
  } catch (e) {
    console.error(e);
    return Response.json({ error: String(e.message || e) }, { status: 500 });
  }
}

export const POST = cachedRoute(rawPOST, { method: "POST", ttl: 600, cdnMaxAge: 0 });
export const GET = getFromBody(POST);
