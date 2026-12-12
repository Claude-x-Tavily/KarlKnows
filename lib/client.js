// One request helper for the whole app. Anything a person typed goes in a POST body (never the URL),
// and the promise always resolves: callers only need to check `result.error`.
export const NET_ERROR = "Karl couldn't reach the server. Check your connection and try again.";
const SERVER_ERROR = "Karl couldn't finish that just now. Please try again in a moment.";

// Lets the server skip saving anything typed while the demo is running.
export const inDemo = () => { try { return !!localStorage.getItem("karl-demo"); } catch { return false; } };

export async function api(path, body, { timeout = 90000, signal } = {}) {
  if (body && inDemo()) body = { ...body, demo: true };
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), timeout);
  const cancel = () => stop.abort();
  signal?.addEventListener("abort", cancel);
  try {
    const r = await fetch(path, body
      ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: stop.signal }
      : { signal: stop.signal });
    const j = await r.json().catch(() => null);
    if (!r.ok || !j) return { ...(j || {}), error: SERVER_ERROR };
    return j.error ? { ...j, error: SERVER_ERROR } : j;
  } catch {
    return { error: signal?.aborted ? "Cancelled." : NET_ERROR };
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", cancel);
  }
}
