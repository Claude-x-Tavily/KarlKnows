import { cachedRoute, getFromBody } from "@/lib/cache";
import { searchAndExtract, sourcesBlock, tavilySearch } from "@/lib/tavily";
import { askClaudeJSON, hasClaude, langLine } from "@/lib/claude";

export const maxDuration = 60;
const TRUST = ["cslb.ca.gov", "oag.ca.gov", "ftc.gov", "fema.gov", "consumerfinance.gov", "insurance.ca.gov", "sf.gov", "dca.ca.gov", "ca.gov"];

// Scam shield: paste a contractor / aid / "FEMA rep" offer, get a verdict against official consumer-protection sources.
async function rawPOST(req) {
  const { offer, lang } = await req.json();
  try {
    const [rules, news] = await Promise.all([
      searchAndExtract(`California disaster repair contractor scams red flags deposit limit license check price gouging: ${String(offer).slice(0, 200)}`, { search_depth: "advanced", include_domains: TRUST }, 3),
      tavilySearch(`San Francisco Bay Area disaster scam warning fake FEMA contractor`, { topic: "news", time_range: "month", max_results: 4 }).catch(() => ({ results: [] })),
    ]);
    const tavily = [
      { api: "search", what: "consumer-protection rules, trusted domains only (CSLB, AG, FTC, FEMA…)", n: (rules.search.results || []).length },
      { api: "extract", what: "full text of top 3 pages", n: rules.extracted.length },
      { api: "search", what: "local scam warnings, last month", n: (news.results || []).length },
    ];
    if (!hasClaude()) return Response.json({ demo: true, verdict: "unknown", why: rules.search.answer, tavily });
    const out = await askClaudeJSON(
      `You are Karl's scam shield for disaster survivors in San Francisco. Judge the offer ONLY against the sources. Real FEMA staff never charge fees or ask for payment to apply; check any contractor license with CSLB. Be concrete, never say an offer is certainly legitimate. ${langLine(lang)}`,
      `OFFER: "${offer}"\n\nOFFICIAL SOURCES:\n${sourcesBlock(rules.search, rules.extracted)}\n\nLOCAL SCAM NEWS:\n${sourcesBlock(news, [])}\n\nReturn JSON: {"verdict":"likely-scam|risky|looks-ok|unknown","why":"2 sentences","redFlags":["short"],"doInstead":["short"],"check":[{"label":"","url":""}]}`
    );
    const known = new Set([...(rules.search.results || []), ...(news.results || [])].map((r) => r.url));
    out.check = (out.check || []).filter((c) => known.has(c.url));
    return Response.json({ ...out, tavily });
  } catch (e) {
    console.error(e);
    return Response.json({ error: String(e.message || e) }, { status: 500 });
  }
}
export const POST = cachedRoute(rawPOST, { method: "POST", ttl: 3600, cdnMaxAge: 0 });
export const GET = getFromBody(POST);
