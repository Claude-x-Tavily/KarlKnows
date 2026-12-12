// Seed for neighborhood communities. Mirrors supabase/migrations/20261212_communities.sql so demo mode
// (which never touches Supabase) and preview mode show the same communities and conversations.
const ago = (m) => new Date(Date.now() - m * 60000).toISOString();

export const COMMUNITIES = [
  { id: "marina", name: "Marina Neighbors", neighborhood: "Marina", aliases: ["marina district", "cow hollow"], emoji: "⛵", description: "Marina and Cow Hollow. Landfill + liquefaction zone: quake and king-tide prep together.", lat: 37.8037, lng: -122.4368 },
  { id: "mission", name: "Mission Mutual Aid", neighborhood: "Mission", aliases: ["mission district", "the mission"], emoji: "🌮", description: "The Mission. Bilingual (English/Español). Flooding around 17th & Folsom, heat, outages.", lat: 37.7599, lng: -122.4148 },
  { id: "outer-sunset", name: "Outer Sunset Neighbors", neighborhood: "Outer Sunset", aliases: ["sunset", "outer sunset", "inner sunset"], emoji: "🌅", description: "Ocean Beach to 19th Ave. Coastal flooding, wind, lots of seniors living alone.", lat: 37.755, lng: -122.501 },
  { id: "richmond", name: "Richmond District Ready", neighborhood: "Richmond", aliases: ["outer richmond", "inner richmond"], emoji: "🌳", description: "Inner and Outer Richmond. Multilingual (English/中文/Русский).", lat: 37.78, lng: -122.483 },
  { id: "tenderloin", name: "Tenderloin Together", neighborhood: "Tenderloin", aliases: ["tl"], emoji: "🏙️", description: "SROs, seniors and unhoused neighbors. Cooling/warming centers and food.", lat: 37.7847, lng: -122.4141 },
  { id: "bayview", name: "Bayview-Hunters Point Ready", neighborhood: "Bayview", aliases: ["hunters point", "bayview-hunters point"], emoji: "🌉", description: "Sea level rise, air quality and outages. Strong NERT team.", lat: 37.7298, lng: -122.3892 },
  { id: "soma", name: "SoMa Neighbors", neighborhood: "SoMa", aliases: ["south of market", "mission bay"], emoji: "🏗️", description: "South of Market and Mission Bay. High-rise residents and families.", lat: 37.7785, lng: -122.4056 },
  { id: "chinatown", name: "Chinatown 華埠街坊", neighborhood: "Chinatown", aliases: ["north beach"], emoji: "🏮", description: "Chinatown and North Beach. Cantonese/Mandarin/English.", lat: 37.7941, lng: -122.4078 },
];

const ann = COMMUNITIES.map((c) => ({ id: c.id + "-announcements", community_id: c.id, kind: "announcements", name: "Announcements", emoji: "📣", description: "Official alerts and updates from moderators. Everyone in the community gets these.", admin_only: true, sort: 0 }));
const g = (id, community_id, name, emoji, description, sort) => ({ id, community_id, kind: "group", name, emoji, description, admin_only: false, sort });
// Real (non-demo) structure: each community has Announcements + one general chat; people make the rest.
export const BASE_GROUPS = COMMUNITIES.flatMap((c) => [
  { id: c.id + "-announcements", community_id: c.id, kind: "announcements", name: "Announcements", emoji: "📣", description: "Official alerts and updates from moderators. Everyone in the community gets these.", admin_only: true, sort: 0 },
  { id: c.id + "-general", community_id: c.id, kind: "group", name: "Neighbors chat", emoji: "💬", description: `Everyone in ${c.neighborhood}. Ask for help, offer help, share what you see.`, admin_only: false, sort: 10 },
]);

// Demo-only groups and conversations below (fictional neighbors for demo mode).
export const GROUPS = [
  ...ann,
  g("marina-chestnut", "marina", "Chestnut St block", "🏠", "Chestnut between Fillmore and Divisadero", 10),
  g("marina-nert", "marina", "Marina NERT team", "🦺", "Neighborhood Emergency Response Team volunteers", 20),
  g("marina-parents", "marina", "Marina parents", "🧒", "School pickups, kid-safe plans, carpools", 30),
  g("marina-seniors", "marina", "Seniors & check-ins", "🧓", "Looking after neighbors who live alone", 40),
  g("marina-3150-fillmore", "marina", "3150 Fillmore (building)", "🏢", "Residents of 3150 Fillmore", 50),
  g("mission-17th", "mission", "17th & Folsom flood block", "🌊", "Basement units near the old Mission Creek", 10),
  g("mission-familias", "mission", "Familias de la Misión", "👨‍👩‍👧", "Padres y familias · bilingual", 20),
  g("mission-nert", "mission", "Mission NERT", "🦺", "NERT volunteers", 30),
  g("sunset-judah", "outer-sunset", "Judah St (40th–48th)", "🏠", "Judah between 40th and 48th", 10),
  g("sunset-seniors", "outer-sunset", "Sunset seniors 長者", "🧓", "Daily check-ins for neighbors living alone", 20),
  g("sunset-nert", "outer-sunset", "Outer Sunset NERT", "🦺", "NERT volunteers", 30),
  g("richmond-nert", "richmond", "Richmond NERT", "🦺", "NERT volunteers", 10),
  g("tenderloin-sro", "tenderloin", "SRO residents", "🏢", "SRO tenants and building managers", 10),
  g("bayview-nert", "bayview", "Bayview NERT", "🦺", "NERT volunteers", 10),
  g("soma-towers", "soma", "High-rise residents", "🏢", "Elevators, water pumps and stairwell plans", 10),
  g("chinatown-seniors", "chinatown", "長者互助 Senior mutual aid", "🧓", "Cantonese-first check-ins", 10),
];

// Neighbors with skills and supplies, used by Karl's matcher. Rough block only, never a full address.
export const NEIGHBORS = [
  { id: "s1", name: "Rosa M.", community_id: "marina", role: "member", block: "Chestnut & Scott", lat: 37.8003, lng: -122.4395, skills: ["Spanish speaker", "CPR"], supplies: ["wagon", "flashlights"] },
  { id: "s2", name: "Tom (moderator)", community_id: "marina", role: "moderator", block: "Chestnut & Pierce", lat: 37.8006, lng: -122.4377, skills: ["NERT", "first aid", "ham radio"], supplies: ["radio", "first aid kit"] },
  { id: "s3", name: "Jules K.", community_id: "marina", role: "member", block: "Chestnut & Fillmore", lat: 37.8009, lng: -122.4361, skills: ["electrician"], supplies: ["generator", "extension cords", "batteries"] },
  { id: "s4", name: "Ben A.", community_id: "marina", role: "member", block: "Lombard & Steiner", lat: 37.7996, lng: -122.4369, skills: ["carpenter"], supplies: ["plywood", "drill"] },
  { id: "s5", name: "Aisha (NERT)", community_id: "marina", role: "member", block: "Bay & Webster", lat: 37.8031, lng: -122.4337, skills: ["nurse", "NERT", "Arabic speaker"], supplies: ["first aid kit", "blood pressure cuff"] },
  { id: "s6", name: "Marco D.", community_id: "marina", role: "member", block: "Fillmore & Bay", lat: 37.8027, lng: -122.4359, skills: ["teacher", "childcare"], supplies: ["car (7 seats)"] },
  { id: "s7", name: "Grace L.", community_id: "marina", role: "member", block: "Beach & Divisadero", lat: 37.8044, lng: -122.4417, skills: ["Cantonese speaker", "pharmacist"], supplies: ["truck", "sandbags"] },
  { id: "s8", name: "Carmen V.", community_id: "mission", role: "moderator", block: "18th & Shotwell", lat: 37.7618, lng: -122.4158, skills: ["Spanish speaker", "social worker"], supplies: ["sandbags", "pump"] },
  { id: "s9", name: "Kevin T.", community_id: "outer-sunset", role: "member", block: "Judah & 44th", lat: 37.7605, lng: -122.5035, skills: ["contractor"], supplies: ["truck", "plywood"] },
  { id: "s10", name: "Wei (admin)", community_id: "outer-sunset", role: "admin", block: "Judah & 46th", lat: 37.7603, lng: -122.5056, skills: ["Cantonese speaker", "Mandarin speaker", "NERT"], supplies: ["generator"] },
];

const m = (group_id, author_name, author_role, kind, body, meta, mins, extra = {}) => ({
  id: "seed-" + group_id + "-" + mins, group_id, user_id: extra.user_id || null, author_name, author_role, kind, body, meta: meta || {},
  reply_to: null, pinned: !!extra.pinned, reactions: extra.reactions || {}, created_at: ago(mins),
});
export function seedMessages() {
  return [
    m("marina-announcements", "Priya (admin)", "admin", "text", "Welcome to Marina Neighbors 👋 Announcements are for official alerts and moderator updates. Chat in the groups below. In an emergency call 911 first.", {}, 2880, { pinned: true, reactions: { "❤️": ["s1", "s2", "s4", "s5"] } }),
    m("marina-announcements", "Karl (official alerts)", "karl", "alert", "NWS: Coastal Flood Advisory for San Francisco shoreline, 10 AM–2 PM. King tide plus surge could flood Marina Blvd and the Marina Green lots.", { key: "seed-coastal", severity: "advisory", source: "https://www.weather.gov/mtr/" }, 300, { reactions: { "🙏": ["s1", "s2", "s3"] } }),
    m("marina-announcements", "Priya (admin)", "admin", "text", "Free sandbags this weekend at the Marina Green parking lot (Sat 9–1). Bring proof of address, up to 10 per household.", { source: "https://www.sfpublicworks.org/services/sandbags" }, 240, { reactions: { "👍": ["s1", "s2", "s3", "s6"] } }),
    m("marina-announcements", "Priya (admin)", "admin", "poll", "When should we hold the block prep night?", { options: ["Tue 7 PM", "Thu 7 PM", "Sat 10 AM"], votes: { 0: ["s1", "s2"], 1: ["s3", "s4", "s5"], 2: ["s6"] } }, 200),
    m("marina-chestnut", "Rosa M.", "member", "text", "Anyone else's garage drain backing up? Water is pooling by 2250 Chestnut.", {}, 95, { user_id: "s1", reactions: { "😮": ["s2"] } }),
    m("marina-chestnut", "Tom (moderator)", "moderator", "text", "Reported it to 311 (#311-20261212-4471). Public Works says a crew is coming within 2 hours.", {}, 80, { user_id: "s2", reactions: { "🙏": ["s1", "s3", "s4"] } }),
    m("marina-chestnut", "Jules K.", "member", "offer", "I have a generator and 2 spare extension cords. Happy to keep fridges with insulin or CPAP machines running if power goes out.", { category: "Power", status: "open" }, 70, { user_id: "s3", pinned: true, reactions: { "❤️": ["s1", "s2", "s4", "s5"] } }),
    m("marina-chestnut", "Ben A.", "member", "request", "Need a ride to the cooling center at the Moscone Rec Center for my dad (uses a cane) around 3 PM.", { category: "Ride", status: "open" }, 40, { user_id: "s4" }),
    m("marina-chestnut", "Rosa M.", "member", "text", "Thanks Tom! Also, Mrs. Chen at 3150 Fillmore doesn't have a phone with texts. I'll knock on her door if anything happens.", {}, 25, { user_id: "s1", reactions: { "❤️": ["s2", "s5"] } }),
    m("marina-nert", "Tom (moderator)", "moderator", "text", "NERT staging point if we activate: Marina Middle School yard (3500 Fillmore). Radios on channel 3.", {}, 600, { user_id: "s2", pinned: true, reactions: { "👍": ["s1", "s2"] } }),
    m("marina-nert", "Aisha (NERT)", "member", "checkin", "Monthly drill check-in: are your go-bag and radio ready?", { answers: { s2: { status: "safe", name: "Tom" }, s3: { status: "safe", name: "Jules K." }, s4: { status: "help", name: "Ben A." } } }, 500, { user_id: "s5" }),
    m("marina-parents", "Lena P.", "member", "text", "If there's a big quake during school hours, Marina Middle keeps kids on site until a listed adult picks up. Update your emergency card!", { source: "https://www.sfusd.edu/" }, 720, { pinned: true, reactions: { "🙏": ["s1", "s2", "s3"] } }),
    m("marina-parents", "Marco D.", "member", "offer", "I walk to Marina Middle at 3 PM every day and can bring 2 extra kids home on Fillmore if parents are stuck downtown.", { category: "Kids", status: "open" }, 150, { user_id: "s6", reactions: { "❤️": ["s1"] } }),
    m("marina-seniors", "Rosa M.", "member", "text", "Daily round: checked on Mrs. Chen (91) and Mr. Alvarez. Both fine, Mrs. Chen needs batteries for her flashlight.", {}, 60, { user_id: "s1", reactions: { "❤️": ["s1", "s2"] } }),
    m("marina-seniors", "Jules K.", "member", "offer", "Dropping off AA batteries and water to anyone who needs them on my block this afternoon.", { category: "Supplies", status: "open" }, 45, { user_id: "s3" }),
    m("marina-3150-fillmore", "Building manager", "admin", "text", "Elevator inspection tomorrow 9–11 AM. If you need help with stairs, reply here.", {}, 400, { pinned: true }),
    m("mission-announcements", "Karl (official alerts)", "karl", "alert", "Heavy rain tonight. Basements near 17th & Folsom flooded in past storms. Move valuables up and keep drains clear.", { key: "seed-mission-rain", severity: "warning", source: "https://sfpuc.org/" }, 180),
    m("mission-17th", "Diego R.", "member", "request", "Mi apartamento está en el sótano. Need help moving boxes upstairs before 8 PM. Tengo pizza 🍕", { category: "Hands", status: "open" }, 50),
    m("mission-17th", "Carmen V.", "moderator", "offer", "Tengo 20 sacos de arena (sandbags) extra en el garaje, 18th & Shotwell. Come get them.", { category: "Supplies", status: "open" }, 35, { user_id: "s8", pinned: true }),
    m("mission-familias", "Carmen V.", "moderator", "text", "Recordatorio: el centro de recursos de la Misión está abierto mañana 10–4. Resource center open tomorrow 10–4.", {}, 300, { user_id: "s8" }),
    m("outer-sunset-announcements", "Wei (admin)", "admin", "text", "High surf and wind advisory through tomorrow. Stay off Ocean Beach; secure trash bins and patio furniture.", { source: "https://www.weather.gov/mtr/" }, 150, { pinned: true }),
    m("sunset-seniors", "Wei (admin)", "admin", "checkin", "早晨! Morning check-in for neighbors living alone. Tap safe or need help.", { answers: { a1: { status: "safe", name: "Mrs. Lau" }, a2: { status: "safe", name: "Mr. Wong" }, a3: { status: "help", name: "Mrs. Ho (needs groceries)" } } }, 90),
    m("sunset-judah", "Kevin T.", "member", "offer", "I have a truck and can do hardware-store runs for sandbags and plywood today.", { category: "Ride", status: "open" }, 120, { user_id: "s9" }),
    m("tenderloin-announcements", "Karl (official alerts)", "karl", "alert", "Cooling center open at Tenderloin Rec Center, 570 Ellis St, 10 AM–8 PM. Water and charging available.", { key: "seed-tl-cool", severity: "info", source: "https://sf.gov/" }, 220),
    m("bayview-announcements", "Andre (admin)", "admin", "text", "Air quality is moderate today. N95 masks at the Bayview library while supplies last.", {}, 260),
  ];
}

// Find the community for a profile's neighborhood or address.
export function communityFor(text, list = COMMUNITIES) {
  const t = String(text || "").toLowerCase();
  if (!t) return null;
  return list.find((c) => t.includes(c.neighborhood.toLowerCase()) || (c.aliases || []).some((a) => t.includes(a))) || null;
}

// Karl's matcher: which neighbors have the skill or supply a request needs. Keyword based, instant and offline;
// /api/community/karl adds Claude's reasoning on top when online.
const SYN = {
  generator: ["power", "electric", "fridge", "cpap", "oxygen", "insulin", "charge", "charging", "outage"],
  "extension cords": ["power", "charge"], batteries: ["batteries", "flashlight", "battery"],
  electrician: ["power", "electric", "wiring", "breaker", "outage"],
  truck: ["ride", "move", "haul", "pickup", "drive", "sandbag"], "car (7 seats)": ["ride", "drive", "pickup", "school", "kids", "cooling center"],
  sandbags: ["sandbag", "flood", "water", "basement"], pump: ["flood", "water", "basement", "pump"],
  nurse: ["medical", "medicine", "injur", "hurt", "oxygen", "insulin", "blood", "sick", "dizzy", "fall"],
  "first aid": ["injur", "hurt", "cut", "bleed", "fall"], "first aid kit": ["injur", "hurt", "cut", "bleed"], CPR: ["unconscious", "breathing", "cpr"],
  pharmacist: ["medicine", "prescription", "insulin", "pharmacy"], "Cantonese speaker": ["cantonese", "chinese", "中文", "mrs. chen"],
  "Mandarin speaker": ["mandarin", "chinese", "中文"], "Spanish speaker": ["spanish", "español", "translate"],
  carpenter: ["board", "window", "plywood", "door"], plywood: ["board", "window", "plywood"], contractor: ["board", "window", "repair"],
  childcare: ["kids", "child", "school", "pickup"], teacher: ["kids", "school"], wagon: ["carry", "move", "boxes"], NERT: ["search", "check", "door", "rescue"],
  radio: ["radio", "no signal", "phones down"], "ham radio": ["radio", "no signal", "phones down"],
};
export function matchHelpers(text, neighbors, excludeId) {
  const t = String(text || "").toLowerCase();
  const out = [];
  for (const n of neighbors) {
    if (!n || n.id === excludeId) continue;
    const hits = [...(n.skills || []), ...(n.supplies || [])].filter((k) => t.includes(k.toLowerCase()) || (SYN[k] || []).some((w) => t.includes(w)));
    if (hits.length) out.push({ ...n, hits });
  }
  return out.sort((a, b) => b.hits.length - a.hits.length).slice(0, 3);
}
