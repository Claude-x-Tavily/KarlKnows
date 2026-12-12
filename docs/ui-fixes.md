# Karl Knows: fixes for the UI/UX review

2026-12-12, branch `ui-refresh`, **not committed**. This tracks every item in [ui-changes.md](ui-changes.md).

**Status:** ✅ fixed · ◐ partly fixed or not verified (the note says what is left).

Of the 111 items, 103 are ✅ and 8 are ◐. None were skipped. ✅ means the change is in the code; only some were exercised in a browser (see [What was checked](#what-was-checked)).

## Behaviour changes to know about

- **Navigation:** bottom bar on phones, one-row header with a menu, and a URL for every screen (`#/act/people`). Prepare and Act are lists of tools; similar tools are merged.
- **Alert level** is now set by rules from the National Weather Service product type, quakes and tides. The AI only writes the text. News is listed separately and never changes the level.
- **One map** (the 3D one) on its own page. The flat Leaflet map is gone.
- **Personal input** is sent by POST with no shared caching. Old `GET ?b=` links to those routes now return 405.
- **Removed:** the separate "Check on" form (merged into My people), alert subscription toggles, drive "Verify me", automatic plan building from a remembered location, and free-text Karl Watch words (now topic chips).
- **Header language** now also saves to the profile, and Ask Karl follows it.

## 1. Broken or unsafe

| ID | | What was done |
|---|---|---|
| B1 | ✅ | Address box is full width in onboarding and My plan; "Use my location" sits below it. |
| B2 | ✅ | All pop-ups and toasts render at the page root. |
| B3 | ✅ | Neighbors uses theme colours only; readable in dark theme. |
| B4 | ✅ | Address suggestions use theme colours. |
| B5 | ✅ | Alert level decided by code; crime and general news moved to "In the news". |
| B6 | ✅ | Alerts refresh every 5 minutes and on return; time and stale state shown. |
| B7 | ✅ | Typed text, addresses and needs go in POST bodies with `no-store`. |
| B8 | ✅ | Each send button says what is sent and to whom. |
| B9 | ✅ | No verified badges; shared drives are "Not verified". |
| B10 | ✅ | One request helper with timeout, plain error and "Try again". |
| B11 | ✅ | "Build my plan" is disabled until there is an address. |
| B12 | ✅ | Cache keys are a hash of the whole input. |
| B13 | ◐ | Notice before submitting; phone numbers, emails and street addresses are removed. **Names are not removed.** |
| B14 | ✅ | Demo snapshots and restores all app data; the server also skips saving plans, rumors and questions made in demo. |

## 2. Structure and navigation

| ID | | What was done |
|---|---|---|
| N1 | ✅ | Bottom bar with icons and labels on phones. |
| N2 | ✅ | One row: logo, alert status, menu (language, theme, help, profile, demo). |
| N3 | ✅ | Opaque header; no sticky sub-tabs left to tuck under it. |
| N4 | ✅ | Section pages with large rows; at most 3 choices inside a tool. |
| N5 | ✅ | Every screen has a URL; Back and reload work. |
| N6 | ✅ | Merged into My risk, Check something, My people and Recover. |
| N7 | ✅ | One Map page with layers and cameras. |
| N8 | ✅ | Each tool ends with its own next step. |
| N9 | ✅ | Visited tools stay loaded, so results are kept. |

## 3. Home

| ID | | What was done |
|---|---|---|
| H1 | ✅ | Order: alert status, what to do now, 911/help, Ask Karl, neighborhood, the rest. |
| H2 | ✅ | Hero text is on the landing page only. |
| H3 | ✅ | Full alert headline. |
| H4 | ✅ | "Call 911" and "Get help" bar; help opens as a bottom sheet, never by itself. |
| H5 | ✅ | One input with mic inside, three suggestions. |
| H6 | ✅ | Quakes, tides, air and Karl Watch are on "Conditions now"; Home shows a note only for a M4+ quake or bad air. Readiness is on Prepare. |
| H7 | ✅ | Topic chips, and it says it runs only while the app is open. |
| H8 | ✅ | Map turns for 5 seconds, then stops; fog fades. |
| H9 | ✅ | Legend and power figure sit under the map. |
| H10 | ✅ | One power figure, with its source. |

## 4. Screen by screen

| ID | | What was done |
|---|---|---|
| L1 | ✅ | One main button; demo and sign in are links. |
| L2 | ✅ | Feature lists cut to one line each (no screenshots added). |
| L3 | ✅ | Onboarding moves and traps focus, closes on Esc, locks scroll. |
| L4 | ✅ | A person can be added in step 3, with "Not now" beside it. |
| L5 | ✅ | Language question removed. |
| R1 | ✅ | Today and tonight first, then "Show week". |
| R2 | ✅ | Short outlook; the rest behind "Details". |
| R3 | ✅ | The plan appears once. |
| R4 | ✅ | "Save offline" wording removed. |
| R5 | ✅ | One saved go-bag list shared by plan and readiness. A non-English plan can repeat some basics. |
| R6 | ✅ | No map under an empty plan; legend uses words. |
| R7 | ✅ | Four cameras first, lazy loading, refresh only when visible, "unavailable" detection (a very uniform real frame could be flagged). |
| R8 | ✅ | Verdict label translated. |
| R9 | ✅ | Honest duration, elapsed time and Cancel. Cancel stops the browser only; the server may still finish. |
| R10 | ✅ | Collapsible playbook. |
| A1 | ✅ | Alert status and instructions come first on Act. |
| A2 | ✅ | One alert list sorted by severity; power shown once. |
| A3 | ✅ | One labelled "Add a person" form. |
| A4 | ✅ | Confirm before deleting a person or damage-log entry. |
| A5 | ✅ | Says what is missing. |
| A6 | ✅ | Phone numbers are tappable. |
| A7 | ✅ | Full-width help rows that say what each number is for; duplicate key fixed. |
| A8 | ✅ | Deadline timeline, keyboard-reachable photo with preview. |
| A9 | ✅ | Scam and rumor verdicts look alike. |
| G1 | ✅ | Neighborhood and latest alert first. |
| G2 | ✅ | Developer notice removed. |
| G3 | ✅ | Join and "I can help" are styled. |
| G4 | ✅ | Full-screen chat on phones with the message box pinned. |
| G5 | ✅ | Empty announcements text no longer asks you to post. |
| G6 | ✅ | One-line chat header. |
| G7 | ✅ | 44px message actions and back button. |
| G8 | ✅ | In-app confirm dialogs. |
| G9 | ✅ | Coins are labelled practice points. |
| U1 | ✅ | Profile is a proper dialog. |
| U2 | ✅ | Labelled, grouped fields with one location field. |
| U3 | ✅ | Subscription toggles removed (the stored value is kept). |
| U4 | ✅ | Save and Close pinned; warns about unsaved changes. |
| U5 | ✅ | "Try the demo" moved off the header. |
| U6 | ✅ | Slim demo banner; collapsible tour card. |
| U7 | ✅ | Exiting demo returns you to where you were. |

## 5. Accessibility

| ID | | What was done |
|---|---|---|
| X1 | ✅ | One dialog component: focus in, trapped, Esc, restored. |
| X2 | ✅ | Visible labels on fields. |
| X3 | ✅ | Status and alert regions for results and errors. |
| X4 | ◐ | Controls on the screens measured are 44px or more. Source links are 32px and links inside sentences are text-sized. |
| X5 | ✅ | Text is 14px or larger on the type scale. |
| X6 | ✅ | `main` landmark, skip link, headings in order. |
| X7 | ✅ | Plain navigation and toggle buttons; no half-built tab pattern. |
| X8 | ✅ | Arrow keys, Enter and Escape in suggestions; labelled readiness ring. |
| X9 | ◐ | `lang` set on most answer blocks, not every one. The risk report now answers in the chosen language (not tried). |
| X10 | ◐ | Motion stops by itself within a few seconds in most places; there is no pause button. |
| X11 | ✅ | Portrait lock removed. |
| X12 | ✅ | The low-contrast card is gone. |
| X13 | ✅ | SVG icons replace emoji icons. |

## 6. Design system

| ID | | What was done |
|---|---|---|
| D1 | ✅ | Type scale 14, 16, 20, 25, 32 (the landing headline scales between sizes). |
| D2 | ✅ | 4px spacing steps, three radii, one shadow. A few older map rules still use one-off values. |
| D3 | ✅ | One action colour; red only for danger. |
| D4 | ✅ | Shared dialog, field, error, loading and empty components; shared button, card and row styles. |
| D5 | ✅ | Inline styles went from 207 to 5. |
| D6 | ◐ | Icon set in place. Chat reactions and some simulated messages still use emoji. |
| D7 | ✅ | Lists and headings replace many nested boxes. |
| D8 | ✅ | No forced capitals. |
| D9 | ✅ | Double check mark gone. |
| D10 | ✅ | Theme colour matches the background. |
| D11 | ✅ | The flat map was removed; the 3D map has a dark style. |
| D12 | ✅ | Urgent screens carry no fog personality. |

## 7. Words

| ID | | What was done |
|---|---|---|
| W1 | ✅ | "Get help" and "My people" used consistently. |
| W2 | ✅ | Sentence case; levels say what to do ("Warning: act now"). |
| W3 | ✅ | Plain errors with a next step. |
| W4 | ✅ | Vendor and build talk removed from the main flow; credit is under "How Karl works". |
| W5 | ✅ | Footer now says tips and checklists are general advice. |
| W6 | ✅ | One language setting; the menu says buttons stay in English. |
| W7 | ◐ | Actions lead and lists are capped at 5 (extra items are hidden or cut). Real AI summary length was not checked. |
| W8 | ✅ | Plurals fixed. |

## 8. States, offline, desktop

| ID | | What was done |
|---|---|---|
| E1 | ✅ | Offline bar with saved plan, 911 and 311. |
| E2 | ◐ | Fonts are self-hosted and the service worker now caches map files. **Not tested offline**: the worker only runs in production. |
| E3 | ✅ | Loading placeholders. |
| E4 | ◐ | Empty states say what to do on most screens; profile screens have no list to show one in. |
| E5 | ✅ | Two columns on wide screens; limited line length. |

## What was checked

- `next build` succeeds.
- At 375px in the browser: every section and tool URL showed no sideways scroll, no unlabelled fields and no logged errors. The only controls under 44px were source links.
- Spot checks: Home in light and dark, desktop 1280px, the drill, menu, profile and help dialogs, a failed rumor request, the offline bar, the demo emergency, the Neighbors chat in dark theme, and demo exit restoring storage.
- Alert rules, redaction and the service worker were tested with throwaway scripts. The live alerts route returned "advisory" with the police story only under news.

## Not checked

Real phones, screen readers, a full keyboard pass, 200% zoom, non-English output, real AI results for most tools, sign-in and live Supabase communities, the whole 11-step tour in one run, "Use my location", microphone and speech, notifications, offline and installed app, and creating a drive.

## Still open

- Data sent before this change may remain in server logs, caches or the database.
- A drive's share link still carries the organizer's name and story, and the create form says so.
- There are no automated tests.
