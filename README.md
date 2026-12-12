# Karl Knows — SF disaster sidekick
*Prepared before. Helped after.* Claude Community x Tavily Build Day, Track 3 "Ready for Anything".

- **Prepare**: address briefing (Tavily search + extract → Claude plan with citations, pins on map)
- **Live alerts**: NWS active alerts + Tavily news search (last 24h) → Claude severity digest
- **Rumor vs real**: Tavily search + extract → Claude verdict with quoted official evidence
- **Get help**: aftermath navigator for FEMA / SBA / D-SNAP / SF programs
- **Map & cams**: Leaflet map + live Caltrans CCTV cameras in SF
- Language selector: Claude answers in the chosen language

Env: `TAVILY_API_KEY`, `ANTHROPIC_API_KEY` (server-side only). Without the Anthropic key the API falls back to Tavily answers.
