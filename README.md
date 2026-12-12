# Karl Knows — SF disaster sidekick
*Prepared before. Helped after.* Claude Community x Tavily Build Day, Track 3 "Ready for Anything".

- **Prepare**: address briefing (Tavily search + extract → Claude plan with citations, pins on map)
- **Live alerts**: NWS active alerts + Tavily news search (last 24h) → Claude severity digest
- **Rumor vs real**: Tavily search + extract → Claude verdict with quoted official evidence
- **Get help**: aftermath navigator for FEMA / SBA / D-SNAP / SF programs
- **Map & cams**: Leaflet map + live Caltrans CCTV cameras in SF
- **Official vs. crowd** (Rumor): Tavily search restricted to official domains next to Reddit/X/Nextdoor, so you see what officials say and what people claim
- **SF playbook**: Tavily Map + Crawl over sf72.org and sf.gov, organized by Claude into shelters, zones, alerts, aid
- **Risk report**: Tavily Research with a structured `output_schema`, rendered as cards
- **Karl Watch**: polls Tavily news for your watch terms and sends a browser notification on anything new
- **Powered by Tavily** trace under answers listing each Tavily call; photos in the news via `include_images`
- **Claim helper**: sourced checklist of what to capture, deadlines with a live countdown, who to notify, a draft damage notice, and an on-device damage log with photos and a CSV inventory
- **Scam check**: paste a contractor or "FEMA agent" pitch, get a verdict against CSLB, AG, FTC and FEMA sources
- Language selector: Claude answers in the chosen language

Env: `TAVILY_API_KEY`, `ANTHROPIC_API_KEY` (server-side only). Without the Anthropic key the API falls back to Tavily answers.
