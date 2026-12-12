import { tavilySearch } from "@/lib/tavily";
import { NO_STORE } from "@/lib/cache";

// Karl Watch: new local news/official posts for the user's watch terms since a given date.
// The client polls this and raises a notification for URLs it hasn't seen.
// POST {area, terms} keeps what the person typed out of the URL; GET ?area&terms still works.
export const GET = (req) => watch(Object.fromEntries(new URL(req.url).searchParams));
export const POST = async (req) => watch((await req.json().catch(() => null)) || {});

async function watch(p) {
  const terms = String(p.terms || "").slice(0, 120);
  const area = String(p.area || "").slice(0, 80);
  const json = (body) => Response.json(body, { headers: NO_STORE });
  if (!terms && !area) return json({ items: [] });
  try {
    const r = await tavilySearch(`${area} San Francisco ${terms}`.trim(), { topic: "news", time_range: "day", max_results: 5, include_answer: false });
    return json({
      items: (r.results || []).filter((x) => x.score > 0.3).map((x) => ({ title: x.title, url: x.url, date: x.published_date })),
      tavily: [{ api: "search", what: "news from the last 24 hours, for your topics" }],
    });
  } catch (e) {
    console.error("watch:", e.message);
    return json({ items: [], error: "Couldn't check the news just now. Karl will try again." });
  }
}
