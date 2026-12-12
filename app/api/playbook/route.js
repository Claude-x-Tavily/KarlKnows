import { cachedRoute, fail } from "@/lib/cache";
import { tavilyCrawl, tavilyMap } from "@/lib/tavily";
import { askClaudeJSON, hasClaude, langLine } from "@/lib/claude";

export const maxDuration = 90;

const ROOTS = ["https://www.sf72.org", "https://www.sf.gov/information/emergency-preparedness"];
const GOAL = "Find pages about emergency shelters, evacuation and tsunami zones, warming and cooling centers, sandbags, emergency alerts (AlertSF), and disaster aid or assistance programs for San Francisco residents";

// Live "SF Playbook": Tavily Map finds the relevant pages, Tavily Crawl reads them, Claude organizes them.
async function rawGET(req) {
  const lang = new URL(req.url).searchParams.get("lang") || "English";
  try {
    const [maps, crawls] = await Promise.all([
      Promise.all(ROOTS.map((u) => tavilyMap(u, { instructions: GOAL, max_depth: 2, limit: 40 }).catch(() => ({ results: [] })))),
      Promise.all(ROOTS.map((u) => tavilyCrawl(u, { instructions: GOAL, max_depth: 2, limit: 12, extract_depth: "basic", timeout: 45 }).catch((e) => (console.error(e), { results: [] })))),
    ]);
    const discovered = maps.reduce((n, m) => n + (m.results || []).length, 0);
    const pages = crawls.flatMap((c) => c.results || []).map((r) => ({ url: r.url, text: (r.raw_content || "").slice(0, 1800) })).filter((p) => p.text);
    const tavily = [
      { api: "map", what: "looked for emergency pages on sf72.org and sf.gov", n: discovered },
      { api: "crawl", what: "read the most relevant pages", n: pages.length },
    ];
    if (!pages.length) return Response.json({ error: "Couldn't read the city's emergency pages right now. Try again in a few minutes, or visit sf72.org.", tavily });
    if (!hasClaude()) return Response.json({ demo: true, sections: [{ title: "Pages Karl found", items: pages.map((p) => ({ name: p.url, detail: p.text.slice(0, 160), url: p.url })) }], tavily });
    const out = await askClaudeJSON(
      `You organize San Francisco emergency pages into a practical playbook. Use ONLY the pages. Every item needs the url it came from. Start each detail with what to do. At most 5 items per section. ${langLine(lang)}`,
      `PAGES:\n${pages.map((p, i) => `[${i + 1}] ${p.url}\n${p.text}`).join("\n\n")}\n\nReturn JSON: {"sections":[{"title":"Shelters & where to go|Know your zone|Alerts & signup|Help after a disaster","items":[{"name":"","detail":"one sentence","url":""}]}]}`
    );
    const known = new Set(pages.map((p) => p.url));
    out.sections = (out.sections || []).map((s) => ({ ...s, title: s.title || s.name || "More", items: (s.items || []).filter((i) => known.has(i.url)) })).filter((s) => s.items.length);
    return Response.json({ ...out, crawledAt: new Date().toISOString(), tavily });
  } catch (e) {
    return fail(e);
  }
}
export const GET = cachedRoute(rawGET, { ttl: 21600, cdnMaxAge: 21600 });
