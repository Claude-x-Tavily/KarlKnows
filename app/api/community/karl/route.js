import { askClaudeJSON, hasClaude, langLine } from "@/lib/claude";
import { searchAndExtract, sourcesBlock } from "@/lib/tavily";
import { fail, NO_STORE } from "@/lib/cache";
import { hasCommunityDb, sbInsert, okGroup } from "@/lib/communityDb";

// Karl inside a group chat.
//   mode "ask":    "@karl where can I get sandbags?" → Tavily search + Claude answer (posted as Karl in live groups)
//   mode "digest": "Catch me up" → summary of a busy group, who needs help, and request↔offer matches
//   mode "match":  a help request + neighbors' skills/supplies → who to ask and why
export const maxDuration = 60;
export async function POST(req) {
  const b = await req.json().catch(() => ({}));
  // Chat messages are personal: never stored by browsers or CDNs.
  const json = (body) => Response.json(body, { headers: NO_STORE });
  try {
    if (b.mode === "ask") return json(await ask(b));
    if (b.mode === "digest") return json(await digest(b));
    if (b.mode === "match") return json(await match(b));
    return fail(null, "Karl can't do that yet.", 400);
  } catch (e) {
    return fail(e, "Karl couldn't look that up just now. Please try again in a moment.");
  }
}

async function ask({ question, neighborhood, group, recent, lang, group_id }) {
  const q = String(question || "").slice(0, 300);
  const web = await searchAndExtract(`San Francisco ${neighborhood || ""} ${q}`, { search_depth: "advanced", time_range: "week" }, 2);
  let answer = web.search.answer;
  if (hasClaude()) {
    const out = await askClaudeJSON(
      `You are Karl, a calm, practical SF disaster sidekick answering inside a neighborhood group chat (${neighborhood || "San Francisco"}, group "${group || ""}"). Use the sources for facts; say when you are unsure. 2–4 short sentences, chat tone, no markdown headings. Point to 911 for emergencies. ${langLine(lang)}`,
      `QUESTION: ${q}\n\nRECENT CHAT:\n${String(recent || "").slice(0, 3000)}\n\nSOURCES:\n${sourcesBlock(web.search, web.extracted)}\n\nReturn JSON {"answer":"...","sources":[{"title":"...","url":"..."}]}`,
      1200
    );
    answer = out.answer || answer;
    web.search.results = out.sources?.length ? out.sources : web.search.results;
  }
  const sources = (web.search.results || []).slice(0, 3).map((r) => ({ title: r.title, url: r.url }));
  let posted = false;
  if (group_id && okGroup(group_id) && hasCommunityDb() && answer) {
    posted = await sbInsert("community_messages", { group_id, author_name: "Karl", author_role: "karl", kind: "text", body: String(answer).slice(0, 1200), meta: { sources } }).catch(() => false);
  }
  return { answer, sources, posted };
}

async function digest({ group, neighborhood, messages = [], lang }) {
  const lines = messages.slice(-60).map((m) => `${m.author_name} [${m.kind}${m.meta?.status ? "/" + m.meta.status : ""}]: ${m.body}`).join("\n");
  if (!hasClaude()) {
    const open = messages.filter((m) => m.kind === "request" && m.meta?.status !== "matched").length;
    return { summary: `${messages.length} ${messages.length === 1 ? "message" : "messages"}. ${open} open ${open === 1 ? "request" : "requests"}.`, urgent: [], matches: [] };
  }
  return askClaudeJSON(
    `You are Karl, summarizing a San Francisco neighborhood group chat (${neighborhood || ""}, "${group || ""}") for someone catching up. Be concrete and brief. ${langLine(lang)}`,
    `CHAT:\n${lines}\n\nReturn JSON {"summary":"2 sentences on what's going on","urgent":["max 3 people or situations that need help now"],"matches":[{"request":"who needs what","offer":"who can help","why":"short"}],"nextStep":"one thing the reader could do"}`,
    1200
  );
}

async function match({ request, neighbors = [], lang }) {
  const list = neighbors.slice(0, 40).map((n) => `${n.id}: ${n.name} · ${n.block || "nearby"} · skills: ${(n.skills || []).join(", ")} · supplies: ${(n.supplies || []).join(", ")}`).join("\n");
  if (!hasClaude()) return { matches: [] };
  return askClaudeJSON(
    `You match a neighbor's help request to nearby people with the right skills or supplies. Only use people from the list. ${langLine(lang)}`,
    `REQUEST: ${String(request).slice(0, 500)}\n\nNEIGHBORS:\n${list}\n\nReturn JSON {"matches":[{"id":"neighbor id","why":"under 12 words"}]} with at most 3 best matches, best first.`,
    600
  );
}
