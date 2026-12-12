// Background facts (cited, non-dated). Anything time-sensitive ("today") is looked up live via Tavily in /api/flood.
// Verified local facts from docs/flood-market-research.md (team research, Dec 12 2026).
export const SF_FACTS = [
  { text: "Free sandbags TODAY (Sat Dec 12), 8 AM to 2 PM at Sunset Elementary parking lot, 41st Ave & Ortega. Up to 10 per address, bring proof of address.", url: "https://www.sfpublicworks.org/services/sandbags", today: true, until: "2026-12-12T14:00:00-08:00" },
  { text: "Sandbags year-round: up to 10 free per SF address, Mon–Sat 8 AM–2 PM at the Marin St / Kansas St gate (proof of address, self-load).", url: "https://www.sfpublicworks.org/services/sandbags" },
  { text: "Report street flooding, sewer backups or clogged drains to 311 (call 3-1-1 or the SF311 app). Street flooding gets a 4-hour response.", url: "https://sf311.org/services/flooding-and-sewer-issues" },
  { text: "Get official alerts: text your ZIP code to 888-777 for AlertSF (you can add home, school and work ZIPs).", url: "https://sf.gov/information/be-know-official-emergency-alerts" },
  { text: "The Mission flooded in a November 2026 storm (two feet of water inside Pink Onion on 14th St). Mission/Folsom is a repeat flood hotspot.", url: "https://missionlocal.org/2026/11/san-francisco-a-disheveled-craziness-mission-restaurants-get-a-taste-of-super-el-nino" },
  { text: "Mayor Lurie declared a local emergency on Oct 23, 2026 to prepare for El Niño.", url: "https://www.sfpuc.gov/about-us/news/mayor-lurie-declares-local-emergency-strengthen-san-franciscos-el-nino-preparedness" },
];
// Facts with an end time drop out once it passes.
export const activeFacts = () => SF_FACTS.filter((f) => !f.until || Date.now() < Date.parse(f.until));
export const factsBlock = () => activeFacts().map((f, i) => `[F${i + 1}] ${f.text} (${f.url})`).join("\n");
