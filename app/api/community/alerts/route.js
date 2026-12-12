import { hasCommunityDb, sbGet, sbInsert, okGroup } from "@/lib/communityDb";

// Auto-post official alerts into a neighborhood community's Announcements (one copy per alert per day, deduped by key).
export const dynamic = "force-dynamic";
export async function POST(req) {
  if (!hasCommunityDb()) return Response.json({ posted: 0, note: "no database" });
  const { community_id, posts = [] } = await req.json().catch(() => ({}));
  if (!okGroup(community_id)) return Response.json({ error: "That group couldn't be found." }, { status: 400 });
  try {
    const [c] = await sbGet(`communities?id=eq.${community_id}&select=id`);
    if (!c) return Response.json({ error: "That group couldn't be found." }, { status: 404 });
    let posted = 0;
    for (const p of posts.slice(0, 4)) {
      if (!p?.key || !p?.body || String(p.key).startsWith("demo-")) continue;
      const ok = await sbInsert("community_messages", {
        group_id: `${community_id}-announcements`, author_name: "Karl (official alerts)", author_role: "karl", kind: "alert",
        body: String(p.body).slice(0, 600), meta: { key: String(p.key).slice(0, 90), severity: ["emergency", "warning", "advisory", "info"].includes(p.severity) ? p.severity : "advisory", source: /^https:\/\//.test(p.source || "") ? p.source : null },
      });
      if (ok) posted++;
      // Earthquakes etc.: open a "mark yourself safe" check-in once, alongside a newly posted alert.
      if (ok && p.checkin) await sbInsert("community_messages", {
        group_id: `${community_id}-announcements`, author_name: "Karl", author_role: "karl", kind: "checkin", pinned: true,
        body: String(p.checkin).slice(0, 300), meta: { auto: true, key: String(p.key).slice(0, 90) + "-ci", answers: {} },
      }).catch(() => {});
    }
    return Response.json({ posted });
  } catch (e) {
    console.error("community alerts:", e);
    return Response.json({ error: "Couldn't post the alert to this group. Please try again." }, { status: 500 });
  }
}
