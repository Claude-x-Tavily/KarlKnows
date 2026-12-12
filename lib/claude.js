const MODEL = process.env.CLAUDE_MODEL || "claude-sonnet-5-5";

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
  });
  if (!res.ok) throw new Error(`Claude ${res.status}: ${await res.text()}`);
  const j = await res.json();
  return j.content.filter((c) => c.type === "text").map((c) => c.text).join("");
}

export async function askClaudeJSON(system, user, maxTokens = 2500) {
  const text = await askClaude(
    system + "\nRespond with ONLY a single valid JSON object, no prose, no code fences.",
    user,
    maxTokens
  );
  const a = text.indexOf("{");
  const b = text.lastIndexOf("}");
  return JSON.parse(text.slice(a, b + 1));
}

export const langLine = (lang) =>
  lang && lang !== "English" ? `Write all user-facing text in ${lang}.` : "";
