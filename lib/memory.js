// Karl's memory: what Karl has seen before for this area and this person, plus the street's real history (Tavily).
import { tavilySearch } from "@/lib/tavily";
import { redact } from "@/lib/db";

const URL_ = process.env.SUPABASE_URL;
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const H = () => ({ apikey: KEY, Authorization: `Bearer ${KEY}` });

async function q(path) {
  if (!URL_ || !KEY) return [];
  try {
    const r = await fetch(`${URL_}/rest/v1/${path}`, { headers: H(), cache: "no-store", signal: AbortSignal.timeout(5000) });
    return r.ok ? r.json() : [];
  } catch { return []; }
}
const enc = (s) => encodeURIComponent(s.replace(/[*,()]/g, " ").trim());
const ago = (d) => { const h = Math.round((Date.now() - new Date(d)) / 36e5); return h < 1 ? "just now" : h < 48 ? `${h}h ago` : `${Math.round(h / 24)}d ago`; };

export async function recall({ area = "", owner = "" }) {
  const key = (area.split(",")[0] || "").trim();
  const [areaPlans, mine, rumors, history] = await Promise.all([
    key ? q(`plans?select=created_at,address,lang,plan&address=ilike.*${enc(key)}*&order=created_at.desc&limit=6`) : [],
    owner ? q(`plans?select=created_at,address,plan&lang=eq.ask&plan->>owner=eq.${enc(owner)}&order=created_at.desc&limit=5`) : [],
    q(`rumor_checks?select=created_at,claim,verdict&order=created_at.desc&limit=6`),
    key ? tavilySearch(`${key} San Francisco history of flooding street flooding past storms power outages`, { max_results: 5 }).catch(() => null) : null,
  ]);
  return {
    yourPastQuestions: mine.map((m) => ({ when: ago(m.created_at), q: m.plan?.q, gist: (m.plan?.a || "").slice(0, 240) })),
    neighborsRecentlyAsked: areaPlans.filter((p) => p.lang === "ask" && p.plan?.owner !== owner).map((p) => ({ when: ago(p.created_at), q: redact(p.plan?.q) })),
    pastRiskBriefingsForArea: areaPlans.filter((p) => p.lang !== "ask").map((p) => ({ when: ago(p.created_at), address: redact(p.address), summary: redact((p.plan?.summary || "").slice(0, 300)), hazards: (p.plan?.hazards || []).map((h) => `${h.name}: ${h.level}`) })),
    communityRumorChecks: rumors.map((r) => ({ when: ago(r.created_at), claim: redact(r.claim), verdict: r.verdict })),
    streetHistory: history ? { answer: history.answer, sources: (history.results || []).map((r) => ({ title: r.title, url: r.url, snippet: (r.content || "").slice(0, 300), date: r.published_date })) } : null,
  };
}

export async function remember({ area, owner, q: question, a }) {
  if (!URL_ || !KEY || !question) return;
  try {
    await fetch(`${URL_}/rest/v1/plans`, {
      method: "POST",
      headers: { ...H(), "Content-Type": "application/json", Prefer: "return=minimal" },
      body: JSON.stringify({ address: area || "San Francisco", lang: "ask", plan: { q: question.slice(0, 300), a: (a || "").slice(0, 1200), owner: owner || null } }),
    });
  } catch {}
}
