import { tavilySearch } from "@/lib/tavily";

// Karl Watch: new local news/official posts for the user's watch terms since a given date.
// The client polls this and raises a notification for URLs it hasn't seen.
export async function GET(req) {
  const p = new URL(req.url).searchParams;
  const terms = (p.get("terms") || "").slice(0, 120);
  const area = (p.get("area") || "").slice(0, 80);
  if (!terms && !area) return Response.json({ items: [] });
  try {
    const r = await tavilySearch(`${area} San Francisco ${terms}`.trim(), { topic: "news", time_range: "day", max_results: 5, include_answer: false });
    return Response.json({
      items: (r.results || []).filter((x) => x.score > 0.3).map((x) => ({ title: x.title, url: x.url, date: x.published_date })),
      tavily: [{ api: "search", what: "news, last 24h, for your watch terms" }],
    });
  } catch (e) {
    return Response.json({ items: [], error: String(e.message || e) });
  }
}
