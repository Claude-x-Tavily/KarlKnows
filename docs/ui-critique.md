# Karl Knows UI/UX critique

2026-12-12. Follows the `design-critique` and `accessibility-review` skills in `.claude/skills/`. No app code was changed.

**Who it's for:** San Francisco residents, including older people and people with low vision, often on a phone and possibly stressed.

**How it was checked:** dev server, mostly at 375×812 (phone), dark theme, live data, not signed in. One look each at desktop (1280×800), light theme and the landing page.

## Overall

The content is strong: live, specific, sourced and actionable ("free sandbags today, 8 to 2, at this address"). The layout buries it. Everything is shown at once, with similar weight, in the same rounded boxes. The biggest win is to answer three questions first on every screen: **Am I in danger? What do I do now? Who can help?**

## What works

- Sources are linked next to claims.
- "Do This Today" is concrete and well placed on Prepare.
- Four top-level sections (Home, Prepare, Act, Neighbors) is a good structure.
- Call 911 and the phone numbers are one tap.
- Read aloud, a light theme and reduced-motion support already exist.
- The landing page is short, with one clear primary button.
- No screen scrolls sideways on a phone.

## Fix first (trust and safety)

Findings 1 to 4 are fixed on the `ui-refresh` branch. Finding 5 is still open.

| # | Finding | Fix |
|---|---|---|
| 1 | While alerts are still loading, the main button says **"Stay ready · ALL-CLEAR"** (`components/People.jsx`, `TapForHelp`). The first load took over 20 seconds here. | Show "Checking alerts…" until there is an answer. |
| 2 | The **logo and name are hidden behind the language picker** on a phone, so there is no visible brand or logo link. | Give the header one row: logo, then a menu for language, theme, demo and sign-in. |
| 3 | The **"Tap for help" button pulses by fading**, so at times it is barely readable and looks disabled. It is the most urgent control. | Keep it solid. Pulse a border or dot if anything. |
| 4 | White on the red **Call 911** button is about **3.1:1** in dark theme (4.5:1 needed at that size). | Darken the red used behind white text. |
| 5 | The alert level read "Warning" on one load and "Advisory" a few minutes later for what looked like the same beach hazard. Not investigated. | Derive the level from the NWS product type, not from generated text. |

## Usability

| Finding | Severity | Recommendation |
|---|---|---|
| The sticky header and tabs take much of the phone screen, and page text shows through behind the header buttons. | High | Shorter, opaque header. Move main navigation to a bottom bar on phones. |
| Sub-tabs overflow with no cue: Prepare has 6 tabs (705px of tabs in 343px), Act has 5 (571px). | High | Cut to 3 or fewer per section, or use a visible list of choices. |
| Home is about 6 phone screens when an alert is active: hero, alert, help panel, map, forecast, quakes, tides, fog meter, chat, watch, next steps, air. | High | Home = alert, what to do, Ask Karl. Move the rest under Prepare or Act. |
| The headline and intro fill the top of Home on every visit and push the alert down. | Medium | Keep the hero on the landing page only. |
| In a warning, the help panel opens by itself and pushes everything down, on Home and on every Act tab. | Medium | A compact alert bar with "Call 911" and "More help" that opens a sheet. |
| Neighbors leads with a demo currency and a setup notice ("community tables aren't set up on the server yet", seen locally). | Medium | Lead with your neighborhood and its alerts. Hide developer messages. |
| Wording varies: "Tap for help", "Get help", "What help can I get?"; "circle", "people", "Check on your people". | Medium | One name each, used everywhere. |

## Visual hierarchy and consistency

- On Home the headline draws the eye first. In an emergency the alert and the action should.
- Alert, banner, help button, cards and notices all use similar rounded boxes, so nothing ranks.
- Two CSS files use 12 font sizes and 11 corner radii, and components add 206 inline `style={{…}}` blocks.
- Emoji serve as icons (🆘 💛 🛟 📞 🔔 🔊), so they differ by device and screen readers read them out.

## Accessibility

| Finding | WCAG | Severity |
|---|---|---|
| Most controls are under 44px tall (Home 40 of 59, Neighbors 26 of 27, Prepare forecast 19 of 20; counts include text links). | 2.5.5 (AAA, and good practice here) | High |
| Much text is under 14px (Neighbors 23 of 44 text blocks, Map & cams 20 of 31, Alerts 18 of 74). | Readability, no fixed rule | High |
| Some fields are named only by their placeholder (Ask Karl, address, rumor, claim and people forms). | 3.3.2, 4.1.2 | Medium |
| Call 911 contrast (finding 4). | 1.4.3 | High |

**Not checked:** keyboard order and focus, screen readers, 200% zoom, contrast in light theme, the other five languages, signed-in and demo flows, the demo tour, real phones.

## Proposed direction

- **Tokens first:** 4 text sizes (16px minimum for body), 8px spacing steps, 2 corner radii, red and amber reserved for danger.
- **A few shared components:** alert bar, action button, card, list row, sheet.
- **Plain hierarchy:** one primary action per screen; details behind "More".

## Order of work, one small PR each

1. Fix findings 1 to 4. Small, safe, worth doing whatever else happens.
2. Tokens and shared components, with no layout change.
3. Header and navigation.
4. Home.
5. Act, then Prepare.
6. Neighbors.
7. Accessibility pass on everything above.

Take before-and-after screenshots for each step, since the app has no automated tests.
