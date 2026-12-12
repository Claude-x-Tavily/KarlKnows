const BASE = "https://api.tavily.com";

async function call(path, body) {
  const res = await fetch(BASE + path, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${process.env.TAVILY_API_KEY}`,
    },
    body: JSON.stringify(body),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Tavily ${path} ${res.status}: ${await res.text()}`);
  return res.json();
}

export const tavilySearch = (query, opts = {}) =>
  call("/search", { query, max_results: 6, include_answer: true, ...opts });

export const tavilyExtract = (urls, opts = {}) =>
  call("/extract", { urls, ...opts });

export const tavilyCrawl = (url, opts = {}) => call("/crawl", { url, ...opts });
export const tavilyMap = (url, opts = {}) => call("/map", { url, ...opts });

// Domain groups for trust-tiered search (official vs. crowd).
export const OFFICIAL = ["sf.gov", "sfdem.org", "sf72.org", "weather.gov", "fema.gov", "ready.gov", "pge.com", "sfmta.com", "bart.gov", "usgs.gov", "cal-adapt.org"];
export const CROWD = ["reddit.com", "x.com", "nextdoor.com", "facebook.com", "threads.net"];

export async function tavilyResearch(input, { maxWait = 50000, ...opts } = {}) {
  const start = await call("/research", { input, model: "mini", ...opts });
  const id = start.request_id || start.id;
  if (!id) return start;
  const t0 = Date.now();
  while (Date.now() - t0 < maxWait) {
    await new Promise((r) => setTimeout(r, 3000));
    const res = await fetch(`${BASE}/research/${id}`, {
      headers: { Authorization: `Bearer ${process.env.TAVILY_API_KEY}` },
      cache: "no-store",
    });
    const j = await res.json();
    if (j.status === "completed" || j.status === "failed") return j;
  }
  return { status: "timeout", request_id: id };
}

// Search then extract the top pages so Claude reads real content, not snippets.
export async function searchAndExtract(query, opts = {}, extractN = 3) {
  const s = await tavilySearch(query, opts);
  const urls = (s.results || []).slice(0, extractN).map((r) => r.url);
  let extracted = [];
  if (urls.length) {
    try {
      const e = await tavilyExtract(urls);
      extracted = (e.results || []).map((r) => ({
        url: r.url,
        content: (r.raw_content || "").slice(0, 4000),
      }));
    } catch (err) {
      console.error(err);
    }
  }
  return { search: s, extracted };
}

export function sourcesBlock(search, extracted) {
  const parts = [];
  (search.results || []).forEach((r, i) => {
    const full = extracted.find((e) => e.url === r.url);
    parts.push(
      `[${i + 1}] ${r.title}\nURL: ${r.url}\n${r.published_date ? `PUBLISHED: ${r.published_date}\n` : ""}${full ? full.content : r.content}`
    );
  });
  return parts.join("\n\n---\n\n");
}
