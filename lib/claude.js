// Fast model for summaries, verdicts and plans; Ask Karl uses its own (bigger) model.
const MODEL = process.env.CLAUDE_FAST_MODEL || "claude-haiku-5-5";

export const hasClaude = () => !!process.env.ANTHROPIC_API_KEY;

export async function askClaude(system, user, maxTokens = 2000) {
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": process.env.ANTHROPIC_API_KEY,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: MODEL,
      max_tokens: maxTokens,
      system,
      messages: [{ role: "user", content: user }],
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(55000),
  });
  if (!res.ok) throw new Error(`Claude ${res.status}: ${await res.text()}`);
  const j = await res.json();
  return j.content.filter((c) => c.type === "text").map((c) => c.text).join("");
}

function parseLoose(text) {
  const a = text.indexOf("{");
  const b = text.lastIndexOf("}");
  return JSON.parse(text.slice(a, b + 1));
}

// How every Karl answer should read.
export const STYLE = "Write in plain words. Lead with what to do, then why. Summaries are at most 2 short sentences; lists have at most 5 items.";

export async function askClaudeJSON(system, user, maxTokens = 4000) {
  const sys = system + "\n" + STYLE + "\nRespond with ONLY a single valid JSON object, no prose, no code fences. Keep strings short and escape any double quotes inside strings.";
  const text = await askClaude(sys, user, maxTokens);
  try {
    return parseLoose(text);
  } catch (e) {
    const fixed = await askClaude("You repair JSON. Output ONLY the corrected valid JSON object.", text, maxTokens);
    return parseLoose(fixed);
  }
}

export const langLine = (lang) =>
  lang && lang !== "English" ? `Write all user-facing text in ${lang}.` : "";
