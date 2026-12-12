import { cachedRoute, getFromBody } from "@/lib/cache";
import { searchAndExtract, sourcesBlock, tavilySearch } from "@/lib/tavily";
import { askClaudeJSON, hasClaude, langLine } from "@/lib/claude";

export const maxDuration = 60;
const GOV = ["fema.gov", "disasterassistance.gov", "sba.gov", "ready.gov", "naic.org", "iii.org", "insurance.ca.gov", "sf.gov", "ca.gov"];

// Claim-documentation helper: what to capture, who to notify and by when, with a draft notice. Sourced from Tavily.
async function rawPOST(req) {
  const { hazard = "flood", housing = "renter", insured = "not sure", lang } = await req.json();
  try {
    const [main, ca] = await Promise.all([
      searchAndExtract(`how to document ${hazard} damage for insurance and FEMA claim: photos, inventory, receipts, deadlines, proof of loss`, { search_depth: "advanced", include_domains: GOV }, 3),
      tavilySearch(`California ${housing} after ${hazard} damage: notify landlord or insurer, habitability, claim rights, deadlines`, { include_domains: GOV, max_results: 5 }).catch(() => ({ results: [] })),
    ]);
    const tavily = [
      { api: "search", what: "claim documentation rules, advanced depth, gov domains only", n: (main.search.results || []).length },
      { api: "extract", what: "full text of top 3 pages", n: main.extracted.length },
      { api: "search", what: `California ${housing} rights and notice rules`, n: (ca.results || []).length },
    ];
    if (!hasClaude()) return Response.json({ demo: true, summary: main.search.answer, tavily });
    const out = await askClaudeJSON(
      `You are Karl's claim-documentation helper for San Francisco residents after a disaster. Use ONLY the sources. Every deadline and rule needs a source url from the sources; "days" is the number of days after the damage date and must be null unless a source states it. Deadlines are only for filing or reporting the damage (insurance claim, proof of loss, FEMA/SBA application, written notice of damage), never lease or move-out deadlines. Never give legal advice; say to confirm deadlines with the insurer. Today is ${new Date().toDateString()}. ${langLine(lang)}`,
      `SITUATION: hazard=${hazard}; housing=${housing}; insured=${insured}\n\nSOURCES:\n${sourcesBlock(main.search, main.extracted)}\n\nMORE SOURCES:\n${sourcesBlock(ca, [])}\n\nReturn JSON: {"summary":"2 sentences","deadlines":[{"label":"","days":60,"source":"url"}],"capture":[{"area":"room or category","items":["what to photograph, film or keep"]}],"notify":[{"who":"","how":"","source":"url"}],"letter":"short written damage notice to the ${housing === "renter" ? "landlord" : "insurer"}, with [placeholders] for name, address, date","tips":["short"]} (max 6 capture areas, max 6 deadlines)`
    );
    const known = new Set([...(main.search.results || []), ...(ca.results || [])].map((r) => r.url));
    out.deadlines = (out.deadlines || []).filter((d) => known.has(d.source)).map((d) => ({ ...d, days: Number.isInteger(d.days) ? d.days : null }));
    out.notify = (out.notify || []).filter((n) => known.has(n.source));
    return Response.json({ ...out, tavily });
  } catch (e) {
    console.error(e);
    return Response.json({ error: String(e.message || e) }, { status: 500 });
  }
}
export const POST = cachedRoute(rawPOST, { method: "POST", ttl: 86400, cdnMaxAge: 0 });
export const GET = getFromBody(POST);
