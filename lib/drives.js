// DRIVES below are demo samples (shown in demo mode, labelled 'Sample drive' on their public page).
// Community-led help drives backed with practice points (not money: nothing is collected).
// Seeded drives work on every device; drives people create travel inside their share link (?d=...) so the link
// works anywhere without a database.
export const WELCOME_COINS = 500;

export const DRIVES = [
  {
    sample: true, id: "marina-sandbags", community_id: "marina", title: "Sandbags & pumps for Marina basements",
    organizer: "Priya S.", org: "Marina Neighbors · NERT",
    story: "King tides and the next atmospheric river will flood garage and basement units along Chestnut, Bay and Beach. We're buying 400 sandbags, 3 sump pumps and a dehumidifier we can lend out, and organizing volunteers to fill and deliver bags to seniors who can't lift them.",
    goal: 5000, raised: 3180, supporters: 41,
    needs: [{ label: "Volunteers to fill sandbags (Sat 9–1)", want: 20, have: 13 }, { label: "Trucks or wagons for delivery", want: 4, have: 2 }, { label: "Spare sump pump", want: 3, have: 1 }],
    updates: [{ at: "2h ago", text: "200 bags filled and stacked at the Marina Green lot. Thank you, Saturday crew!" }, { at: "yesterday", text: "Public Works confirmed free sand pickup for us." }],
    recent: [{ name: "Jules K.", amount: 200 }, { name: "Grace L.", amount: 50 }, { name: "Anonymous (Oakland)", amount: 500 }],
  },
  {
    sample: true, id: "sunset-seniors-power", community_id: "outer-sunset", title: "Backup power for Sunset seniors on oxygen",
    organizer: "Wei L.", org: "Outer Sunset Neighbors",
    story: "Twelve neighbors on Judah and Kirkham use oxygen concentrators or CPAP and live alone. If PG&E cuts power in a storm, they have hours, not days. We're placing portable power stations in their homes and training a Cantonese-speaking check-in crew.",
    goal: 8000, raised: 5420, supporters: 63,
    needs: [{ label: "Cantonese/Mandarin speakers for check-ins", want: 8, have: 5 }, { label: "Portable power stations (loan or donate)", want: 12, have: 7 }],
    updates: [{ at: "5h ago", text: "Mrs. Lau's power station is installed and tested. 7 of 12 done." }],
    recent: [{ name: "Kevin T.", amount: 100 }, { name: "Anonymous (Seattle)", amount: 1000 }],
  },
  {
    sample: true, id: "mission-flood-recovery", community_id: "mission", title: "Mission basement flood recovery fund",
    organizer: "Carmen V.", org: "Mission Mutual Aid",
    story: "Familias en unidades de sótano cerca de 17th & Folsom perdieron muebles y comida en la última tormenta. Fondos para colchones, comida y ayuda con solicitudes de FEMA y la ciudad. Bilingual volunteers help families apply for city and FEMA aid.",
    goal: 10000, raised: 2240, supporters: 28,
    needs: [{ label: "Bilingual volunteers for aid applications", want: 6, have: 2 }, { label: "Mattresses (new or like-new)", want: 10, have: 3 }],
    updates: [{ at: "1d ago", text: "First 4 families received grocery cards and mattresses." }],
    recent: [{ name: "Diego R.", amount: 25 }, { name: "Anonymous (LA)", amount: 300 }],
  },
];

export const findDrive = (id) => DRIVES.find((d) => d.id === id) || null;

// Share-link encoding for user-made drives: base64url JSON.
export function encodeDrive(d) {
  const s = JSON.stringify(d);
  const b = typeof window === "undefined" ? Buffer.from(s, "utf8").toString("base64") : btoa(unescape(encodeURIComponent(s)));
  return b.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
// Anyone can edit a link, so only the text the organizer typed is read back. Verification, "sample" status,
// totals, supporters and updates are never taken from a link.
const text = (v, max) => (typeof v === "string" ? v.slice(0, max) : "");
export function decodeDrive(b) {
  try {
    const s = String(b).replace(/-/g, "+").replace(/_/g, "/");
    const json = typeof window === "undefined" ? Buffer.from(s, "base64").toString("utf8") : decodeURIComponent(escape(atob(s)));
    const d = JSON.parse(json);
    if (!d || !text(d.id, 80) || !text(d.title, 120)) return null;
    return {
      id: text(d.id, 80), community_id: text(d.community_id, 40), title: text(d.title, 120), story: text(d.story, 2000),
      organizer: text(d.organizer, 60) || "Neighbor", org: text(d.org, 80), goal: Math.max(1, Number(d.goal) || 1000),
      needs: (Array.isArray(d.needs) ? d.needs : []).slice(0, 12).map((n) => ({ label: text(n?.label, 120), want: Math.max(1, Number(n?.want) || 5), have: 0 })).filter((n) => n.label),
      raised: 0, supporters: 0, updates: [], recent: [],
    };
  } catch { return null; }
}
