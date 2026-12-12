// Client helper: send bodies as a cacheable GET (?b=json) so repeat questions load instantly.
export async function api(path, body) {
  const url = body ? `${path}?v=2&b=${encodeURIComponent(JSON.stringify(sortKeys(body)))}` : path;
  const r = await fetch(url);
  return r.json();
}
function sortKeys(o) { return Object.fromEntries(Object.keys(o).sort().map((k) => [k, o[k] ?? ""])); }
