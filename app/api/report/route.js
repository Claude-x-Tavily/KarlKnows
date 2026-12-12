import { cachedRoute, fail } from "@/lib/cache";
import { tavilyResearch } from "@/lib/tavily";

export const maxDuration = 90;

const SCHEMA = {
  properties: {
    summary: { type: "string", description: "Two-sentence overview of the neighborhood's disaster risk" },
    risks: { type: "array", description: "Top hazards for this neighborhood", items: { type: "object", properties: {
      hazard: { type: "string", description: "Hazard name, e.g. street flooding" },
      level: { type: "string", description: "low, moderate or high" },
      why: { type: "string", description: "Why this neighborhood is exposed" },
      history: { type: "string", description: "Past documented events here, with years" } }, required: ["hazard", "level", "why"] } },
    history: { type: "array", description: "Documented past disasters affecting this area", items: { type: "string", description: "One event with its year" } },
    actions: { type: "array", description: "Five concrete preparedness actions for residents", items: { type: "string", description: "One action" } },
  },
  required: ["summary", "risks", "actions"],
};

// Tavily Research with a structured output_schema: sourced neighborhood risk report rendered as cards.
async function rawPOST(req) {
  const { area, lang } = await req.json();
  const language = ["Español", "中文", "Tagalog", "Tiếng Việt", "Русский"].includes(lang) ? lang : "English";
  if (!area) return Response.json({ error: "Type a San Francisco neighborhood, then try again." }, { status: 400 });
  try {
    const r = await tavilyResearch(
      `Disaster risk report for the ${area} neighborhood of San Francisco: flood, earthquake, liquefaction, tsunami, fire, heat and power-outage risk, with documented past events and what residents should do. Write every text field in ${language}; keep the risk level as low, moderate or high.`,
      { output_schema: SCHEMA, citation_format: "numbered", maxWait: 80000 }
    );
    if (r.status !== "completed") return Response.json({ error: "The report is taking longer than usual. Please try again in a minute." }, { status: 504 });
    const c = typeof r.content === "string" ? JSON.parse(r.content) : r.content;
    return Response.json({ ...c, sources: (r.sources || []).slice(0, 8), tavily: [{ api: "research", what: "research across several sources", n: (r.sources || []).length }] });
  } catch (e) {
    return fail(e);
  }
}
export const POST = cachedRoute(rawPOST, { ttl: 86400 });
