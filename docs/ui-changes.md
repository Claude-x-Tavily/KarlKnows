# Karl Knows: full UI/UX review and change list

2026-12-12, branch `ui-refresh`. Review only, no app code changed. This goes much deeper than [ui-critique.md](ui-critique.md) and replaces its priority order.

## Verdict

The content is Karl's strength: live, local, sourced and actionable. The interface is not ready for the people it is meant for. Several core things are broken on a phone or in dark theme, the alert level can be driven by crime news, and some on-screen promises about privacy and verification are not true. Fix those before any visual redesign.

Beyond the bugs, the design problem is that everything is shown at once, at the same weight. Each screen should answer three questions first: **Am I in danger? What do I do now? Who can help?**

### Top 10

1. The address box is 30px wide on phones, in onboarding and My plan.
2. Practice drills and the "Set up profile" window open off-screen.
3. Neighbors is unreadable in dark theme.
4. Address suggestions are dark text on a dark background in light theme.
5. A police incident raised the citywide level to "Warning" and turned on the red help panel.
6. The alert level never refreshes while the app is open, and shows no time.
7. Names, addresses and medical needs are sent in URLs that are set to be publicly cached.
8. Anyone can make a "Verified organizer" page on the app's own domain.
9. A failed request leaves the button on "Checking…" forever.
10. Home and Act bury the alert's guidance under the hero, help panel and many cards.

## How it was checked

- Dev server, live data, built-in browser at 375×812, with spot checks at 320×640 and 1280×800, light and dark, signed out, and demo mode.
- AI answers (plan, rumor, aftermath, report, claim, scam, check-on) used stand-in data, so their layout was checked but not their writing. The SF playbook, forecast, alerts, power, quakes and tides were live.
- Automated checks for control size, text size, contrast (Home, Prepare, Act) and missing labels.
- Browser storage was restored afterwards.

**Evidence:** **S** seen on screen, **M** measured in the page, **C** read in the code, not reproduced.
**Priority:** **P0** broken or unsafe, **P1** badly hurts the main task, **P2** clear best-practice gap, **P3** polish.
**Size:** **S** a few lines, **M** one component, **L** several screens.

---

## 1. Broken or unsafe (P0)

| ID | Problem | Change | Ev. | Size |
|---|---|---|---|---|
| B1 | **Address input collapses to 30px** and "My location" overflows the card (onboarding step 1, Prepare → My plan). The first thing a new user is asked to do is nearly impossible. Cause: `.row>.go{width:100%}` under 560px also hits the location button. | Exclude it from that rule, or stack input and a smaller "Use my location" text button. | S M | S |
| B2 | **Pop-ups inside animated panels open off-screen.** Drill: card at y=1952 on an 812px screen, so only a dimmed page shows. "Set up profile" in Ask Karl: card top at −495. Neighbors confirmation toast: below the screen. Cause: `.panel` keeps a `transform` after its animation, which traps `position:fixed`. | Render all dialogs and toasts at the page root (native `<dialog>` or a portal), and drop the `both` fill on `.panel`. | S M | M |
| B3 | **Neighbors is unreadable in dark theme.** Messages, pinned note, "Catch me up" and drive cards are pale text on white. `app/community.css` has about 30 hard-coded colours and no dark rules. | Replace every hex value with theme variables. | S | M |
| B4 | **Address suggestions are invisible in light theme:** text `#14213D` on a hard-coded `#0F2233` list. | Use `--surface` and `--ink`. | S M | S |
| B5 | **Alert level is chosen by the AI and can be raised by non-disaster news.** The API returned `warning` because of a police hostage incident and fire; the only NWS product was a Beach Hazards Statement. This turns on the pulsing red "TAP FOR HELP", opens the 911 panel and marks the Act tab. It also explains the "Warning"/"Advisory" flip noted earlier. | Set the level by rules from NWS product type, plus explicit quake and tide thresholds. The AI only writes the summary. Put crime and general news in a separate, lower "In the news" list. | S | M |
| B6 | **Alerts never refresh.** They are fetched on load and when language or profile changes. An open app keeps the old level, "Turn on alerts" cannot fire for a new warning, and no time is shown. | Poll every few minutes and on return to the tab. Show "Updated 2:14 PM" and a stale state. | C | S |
| B7 | **Personal details travel in URLs.** Plan, check-on, aftermath, claim, scam and rumor requests are sent as `GET ?b=<everything typed>` with public CDN cache headers. Alerts sends medical needs the same way. These end up in server logs and caches. | Use POST with no shared caching for anything a person typed. Cache only public feeds. | C | M |
| B8 | **On-screen privacy promises are inaccurate.** "Saved only on this device. Nothing is shared until you tap send" (My people), but Check sends name, address and needs to the server and an AI. Onboarding says the address "stays on this device", but it is sent for lookup and research. | Say plainly what is sent, when, and to whom, next to the button that sends it. | C | S |
| B9 | **"✔ Verified organizer" can be forged.** A drive is read from the link itself, so editing the link gives a page on Karl's domain showing "Verified organizer · City of San Francisco". Verification in the app is one tap. | Remove the badge unless the server verified it. Label shared drives "Not verified". | S | S |
| B10 | **A network failure hangs the screen.** Rumor check stayed on "Checking…" with the button disabled and no message. Plan, aftermath, check-on and power use the same pattern. | One shared request helper with timeout, catch, a plain message and "Try again". | S C | M |
| B11 | **"Build my plan" with an empty box silently plans for the Mission District** and saves it offline as your plan. | Disable until there is an address, or ask. | S | S |
| B12 | **Cached answers can be shared across different inputs.** The cache key is cut at 200 characters, so two long scam messages or situations that start alike get the same answer. | Hash the full input. | C | S |
| B13 | **Rumor claims are shown to everyone** under "What SF is asking right now", with no notice. Someone may type names or addresses. | Say so before submitting, or stop showing raw text. | C | S |
| B14 | **Demo mode is not sealed off.** It says "nothing is saved", but only profile and people are backed up. A plan, damage log, go-bag ticks or drill scores made in demo stay in your real data. | Give demo mode its own storage prefix. | C | M |

## 2. Structure and navigation

| ID | Pri | Change | Why / evidence | Size |
|---|---|---|---|---|
| N1 | P1 | On phones, move the four main sections to a **bottom bar** with icon and label. | The sticky header is 115px (128px with a badge, 216px at top in demo), about 14 to 27% of the screen. (M) | M |
| N2 | P1 | **One-row header:** logo and name, alert status, one menu holding language, theme, profile and demo. | Name is hidden under 480px; language shows as "En…" at 320px; page text shows through the translucent header. (S) | M |
| N3 | P1 | Make the header opaque and set sticky offsets from its real height. | Sub-tabs stick at 105px under a 115px header, so their top is covered. (M) | S |
| N4 | P1 | Replace 6 and 5 scrolling sub-tabs with a **short section page** (a list of large rows) or at most 3 tabs. | Tabs are 705px wide in 343px; "Risk report" and "Scam check" are hidden with no cue. (M) | L |
| N5 | P1 | Give every section and tool a **URL**, so Back, refresh, bookmarks and shared links work. | All views are in-page state; refresh returns to Home and Back leaves the app. (C) | M |
| N6 | P2 | Merge overlapping tools: forecast + risk report + playbook → "My risk"; rumor + scam → "Check something"; My people + the second "Check on" form → "My people"; aftermath + claim → "Recover". | 11 tabs, several doing nearly the same thing. | L |
| N7 | P2 | Move **Map** to one place with layers, instead of a 3D map on Home and a different flat map under three tabs. | Two map libraries, two legends, two visual styles. (S C) | L |
| N8 | P2 | Remove "Next: what to do when it hits" from every Prepare tab; end each tool with its own next step. | It appears even under an empty form. (S) | S |
| N9 | P2 | Keep each tab's results when switching away. | Only My plan stays mounted; other results are lost and re-requested. (C) | M |

## 3. Home

| ID | Pri | Change | Why / evidence | Size |
|---|---|---|---|---|
| H1 | P1 | New order: **alert status with time and source → what to do now → Call 911 / help → Ask Karl → my neighborhood → everything else.** | Page is about 5 phone screens (4,200px) when calm. (M) | L |
| H2 | P1 | Show the hero headline and intro on the landing page only. | It pushes the alert below about 40% of the screen on every visit. (S) | S |
| H3 | P1 | Show the whole alert headline, or add "More". Never cut off the action. | Three-line clamp cut "avoid underpasses and basements" from a flood warning. (S) | S |
| H4 | P1 | Replace the auto-opening help panel with a compact bar: "Call 911" and "More help" (bottom sheet). | It fills the screen on Home and every Act tab; on desktop it leaves a large empty column beside the map. (S) | M |
| H5 | P2 | Make Ask Karl compact: one input with mic inside, 2 or 3 suggestions. Short title. | Title wraps to 3 lines; mic, input, speaker, send and 6 chips stack into a full screen; placeholder is cut off. (S) | M |
| H6 | P2 | Move quakes, tides, air, Karl Watch and the readiness score under a "Conditions" or Prepare area; show them on Home only when something is notable. | Calm-day data competes with urgent items; Air sits below the "next step" cards. (S) | M |
| H7 | P2 | Karl Watch: plain topic chips, not a query string; say it stops when the app closes. | The box reads `flood OR outage OR evacuation OR clos…`. (S) | S |
| H8 | P2 | 3D map: stop the endless rotation and fog after a few seconds or add pause; consider a static preview that opens full screen. | Motion over 5s needs a pause control; it costs battery during outages. (S C) | M |
| H9 | P2 | Tidy map overlays. Attribution, legend and the outage chip overlap. | (S) | S |
| H10 | P2 | Use one power figure and name its source. | Map chip said "21 customers without power in SF"; Act said 9 in SF and 21 in SF County. (S) | S |

## 4. Screen by screen

### Landing and onboarding

| ID | Pri | Change | Ev. | Size |
|---|---|---|---|---|
| L1 | P2 | One primary action ("Get started"), with "Try the demo" and "Sign in" as text links. The three buttons wrap to two lines each. | S | S |
| L2 | P3 | Cut the Prepare/Act feature lists to one line each, or show real screenshots. | S | S |
| L3 | P1 | Onboarding: move focus into the dialog, trap it, close on Esc, lock page scroll. | M | M |
| L4 | P2 | Step 3 should let you add one person there, or be removed. Show "Not now" beside "Add my people". | S | M |
| L5 | P3 | Drop the language question (it is in the header) or ask it first, before any English text. | S | S |

### Prepare

| ID | Pri | Change | Ev. | Size |
|---|---|---|---|---|
| R1 | P1 | Forecast: show today and tonight, then a compact day list or "Show week". Now 8 stacked cards. | S | S |
| R2 | P2 | Forecast outlook: 2 or 3 short sentences with bullets; the rest behind "Details". | S | S |
| R3 | P1 | My plan: show the plan **once**. A full "Saved plan" copy appears under the new briefing. | S | S |
| R4 | P1 | Remove "tap Save offline": no such button; plans save by themselves. | S | S |
| R5 | P1 | Merge the three checklists (plan go-bag, readiness go-bag, claim capture) into one saved list. Plan ticks are lost on reload. | C | M |
| R6 | P2 | Hide the map until there is something to show. Label legend entries in words and only for types present. Now raw keys `home shelter cooling hospital info alert`. | S | S |
| R7 | P1 | Cameras: do not mark "Temporarily Unavailable" or blank frames as **LIVE**. Show last-updated time, lazy-load, show a few with "More", and stop refreshing off-screen ones (12 images every 15s now). | S C | M |
| R8 | P2 | Rumor verdict: translate the visible label (only the spoken one is translated). | C | S |
| R9 | P2 | Long waits (20 to 60s): show real progress or an honest "about 30 seconds", with Cancel. The step ticks run on a timer, not on real progress. | C | M |
| R10 | P2 | Playbook: collapsible sections and a short summary; now a long wall of text with tiny source links. | S | S |

### Act

| ID | Pri | Change | Ev. | Size |
|---|---|---|---|---|
| A1 | P1 | In an emergency, put alert instructions first. In demo warning, the tabs start 1,350px down. | M | M |
| A2 | P1 | Alerts: one list sorted by severity. Power, "What's happening" and "Official NWS alerts" currently compete and repeat, and power appears twice (card plus checker). | S | M |
| A3 | P1 | My people: one "Add person" form with visible labels. Remove the second unlabeled "Check on Mom" form below it, which is prefilled "Mom". | S | M |
| A4 | P1 | Ask before deleting a person or a damage-log entry, or offer Undo. Name the ✕ buttons ("Remove Mom"). | C | S |
| A5 | P2 | Say why "Add" did nothing when name or address is missing. | C | S |
| A6 | P2 | Make phone numbers in help, claim and scam results tappable. They are plain text. | S | S |
| A7 | P2 | Help list: full-width rows at least 48px tall, with what each number is for. Fix the duplicate key (two "311" rows), which shows as an error in development. | S | S |
| A8 | P2 | Claim helper: put deadlines first as a timeline; make "Photo" keyboard reachable (the file input is `hidden`); show the chosen photo. | S C | M |
| A9 | P3 | Scam and rumor verdicts should look alike: same large verdict at top. | S | S |

### Neighbors and drives

| ID | Pri | Change | Ev. | Size |
|---|---|---|---|---|
| G1 | P1 | Lead with my neighborhood and its latest alert. Move coins and "What I can offer" below or into profile. | S | M |
| G2 | P1 | Remove the developer notice "community tables aren't set up on the server yet". Say "Messages stay on this device". | S | S |
| G3 | P1 | Style the **Join** and **I can help** buttons; they render as raw browser buttons (`.tab` is only styled inside some containers). | S | S |
| G4 | P1 | Phone chat should be full screen with the message box pinned to the bottom. Now a fixed-height box inside a scrolling page; the box is below the fold. | S | M |
| G5 | P2 | Announcements: empty state must not say "Say hi to your neighbors" where you cannot post. | S | S |
| G6 | P2 | Chat header: one line for group name and community; icon-only "Catch me up" on phones. It now wraps to 4 lines. | S | S |
| G7 | P2 | Message actions: long-press or a 44px button. The "⌄" is 20×18px and faded; reactions are 21px tall; back is 28×31px. | M | S |
| G8 | P3 | Replace `confirm()` for leaving with an in-app dialog. | C | S |
| G9 | P2 | Drives: label coins "practice points" or hide until real. A wallet of fake money next to real emergencies is confusing and undermines trust. | S | S |

### Profile, sign-in, demo

| ID | Pri | Change | Ev. | Size |
|---|---|---|---|---|
| U1 | P1 | Profile dialog: give it a dialog role, focus handling and Esc. | M | S |
| U2 | P2 | Visible labels on all profile fields; one location field instead of address plus neighborhood; group into "Home", "Household", "Alerts". | S | M |
| U3 | P2 | "Alert subscriptions" only affects Ask Karl. Make it filter alerts or remove it. | C | S |
| U4 | P2 | Pin Save and Close; warn about unsaved changes (tapping outside discards them). | C | S |
| U5 | P1 | Take "Try demo" out of the header for people who have started; it is the brightest control there, next to real emergency tools. Put it on the landing page and in the menu. | S | S |
| U6 | P2 | Demo banner: one slim line with "Exit"; remove the duplicate "Simulate flood warning". The tour card covers about a quarter of the screen; make it collapsible. | S M | S |
| U7 | P2 | "Exit demo" sends a returning guest back to the landing page. Return them where they were. | C | S |

## 5. Accessibility (target WCAG 2.2 AA)

| ID | Pri | WCAG | Problem → change | Ev. | Size |
|---|---|---|---|---|---|
| X1 | P0 | 2.4.3, 2.1.2 | No dialog (profile, drill, onboarding) moves or traps focus; profile and drill lack Esc; profile lacks `role="dialog"`. → one Dialog component. | M | M |
| X2 | P1 | 1.3.1, 3.3.2 | Many fields are named only by placeholder (people, check-on, claim log, rumor, scam, aftermath, profile, address). → visible labels. | M | M |
| X3 | P1 | 4.1.3 | No live regions: alert changes, results, errors and "Saved" are silent to screen readers. → `role="status"` / `role="alert"`. | M | S |
| X4 | P1 | 2.5.8 / 2.5.5 | Most controls are under 44px (roughly two thirds to nearly all of them, depending on the screen). Source links are under 24px. Map pins 22px, legend chips 24px. → 48px for actions, 44px minimum. | M | M |
| X5 | P1 | 1.4.4 | 13px and 14px are the most used sizes; some text is 9 to 12px. → 16px body, 14px minimum. | M | M |
| X6 | P2 | 2.4.1, 1.3.1 | No `main` landmark or skip link. Headings jump from h1 to h3. | M | S |
| X7 | P2 | 4.1.2 | Sub-tabs claim `role="tab"` but have no tab panel or arrow keys. → complete the pattern or use plain navigation. | M C | S |
| X8 | P2 | 2.1.1 | Address suggestions cannot be chosen with arrow keys; photo upload and the readiness ring are unclear to keyboard users. | C | M |
| X9 | P2 | 3.1.2 | Page stays `lang="en"` when answers are in another language, so screen readers mispronounce. → set `lang` on answer blocks. | C | S |
| X10 | P2 | 2.2.2 | Endless map rotation, fog and pulsing dots. Reduced motion is respected; others need a pause. | S | S |
| X11 | P2 | 1.3.4 | Installed app is locked to portrait. → remove `orientation`. | C | S |
| X12 | P3 | 1.4.3 | "Alert active: open" is 3.15:1 in light theme. Everything else sampled on Home, Prepare and Act passed. | M | S |
| X13 | P3 | 1.1.1 | Emoji as icons are read aloud ("SOS button", "yellow heart"). → SVG icons with `aria-hidden`. | C | M |

## 6. Design system

| ID | Pri | Change | Evidence | Size |
|---|---|---|---|---|
| D1 | P1 | **Type scale of 5:** 14, 16, 20, 25, 32. | 16 different pixel sizes across CSS and components. (C) | M |
| D2 | P1 | **Spacing on a 4/8px grid**, 2 or 3 radii, one shadow. | Many one-off values; 11 radii. (C) | M |
| D3 | P1 | **Colour roles:** red and orange only for danger, one primary action colour, theme variables everywhere. | Red/brick is used for "Get started", "Next", Act heading, Ask Karl border and danger alike. (S) | M |
| D4 | P1 | **Shared components:** Button (primary, secondary, quiet, danger), Card, ListRow, Field, Dialog/Sheet, Banner, StatusPill, Empty, Error, Loading. | `.tab` is used for tabs, buttons, chips and links, and looks different by container. (S C) | L |
| D5 | P2 | Move inline styles into those components. | 207 `style={{…}}` blocks. (C) | L |
| D6 | P2 | One SVG icon set instead of emoji. | Emoji differ by device and carry meaning alone. (S) | M |
| D7 | P2 | Fewer boxes: group with headings and dividers; reserve borders for things you can act on. | Alert, info, tool and notice all look the same; boxes sit inside boxes. (S) | M |
| D8 | P2 | Stop `text-transform: capitalize` on banners and pills. | "Do This Today", "3 Days Left", "People Online Say". (S) | S |
| D9 | P3 | Fix double check mark "✓ ✓ Saved Offline". | (S) | S |
| D10 | P3 | Match `theme-color` and manifest colours to the real background, per theme. | `#E7EAE8` against `#F6F1EA`. (C) | S |
| D11 | P3 | Dark map tiles for the flat map in dark theme. | Tile source is fixed to light grey. (C) | S |
| D12 | P3 | Keep Karl's fog personality for landing, empty states and the readiness score, not for urgent screens. | | S |

## 7. Words

| ID | Pri | Change |
|---|---|---|
| W1 | P1 | One name per thing: "Get help" (not also "Tap for help", "What help can I get?"); "My people" (not also "circle"). |
| W2 | P1 | Sentence case everywhere; no all-caps "TAP FOR HELP · WARNING". Say what the level means: "Warning: act now". |
| W3 | P1 | Errors in plain words with a next step, never `Error: …` or raw upstream text. |
| W4 | P2 | Remove vendor and build talk from the main flow: "Powered by Tavily · 3 calls", "Claude + Tavily", "Tavily extract: reading…", "set up on the server". Keep credits in About. |
| W5 | P2 | "Every claim is cited" is in the footer, but tips and checklists have no citations. Cite them or soften the line. |
| W6 | P2 | The language control says "Karl answers in", but Ask Karl follows the profile language, not this control. Use one setting, and say the interface stays English (or translate it). |
| W7 | P2 | Lead with the action, then the reason. Cap AI summaries at about 2 short sentences and lists at 5. |
| W8 | P3 | Fix "1 calls" and similar plurals. |

## 8. States, offline, desktop

| ID | Pri | Change | Ev. | Size |
|---|---|---|---|---|
| E1 | P1 | Offline: an "Offline" bar, saved plan and emergency numbers reachable from Home. Now buried under Prepare → My plan. | C | M |
| E2 | P2 | Maps, map styles and fonts come from other sites and are not saved for offline. Host or cache them, or show a clear offline fallback. | C | M |
| E3 | P2 | Loading: placeholders that hold space, so content does not jump. | C | M |
| E4 | P2 | Empty states that say what to do, with a button. | S | S |
| E5 | P2 | Desktop: two columns (status and actions; map), a readable line length (~70 characters), no full-width paragraphs. | S | M |

## What works, keep it

- Sources beside claims, and honest "couldn't check" states for alerts, quakes, tides and air.
- "Do this today": concrete, dated, with a place. Make this the model for the whole app.
- One-tap 911, call and text links; nothing is sent without you.
- Four top-level sections; rumor verdicts with "officials say" against "people online say".
- Read aloud, light and dark themes, reduced-motion support, 16px inputs.
- No sideways scrolling at 320px or 375px on the screens checked.
- Good contrast on the sampled Home, Prepare and Act screens in both themes.

## Suggested order

| Step | What | Items |
|---|---|---|
| 1 | Unbreak the screens (small, safe PRs) | B1–B4, B11, G3, R4 |
| 2 | Trust and privacy | B5–B10, B12–B14, W5 |
| 3 | Tokens and shared components, no layout change | D1–D5, X1–X5 |
| 4 | Header and bottom navigation, URLs | N1–N3, N5 |
| 5 | Home and Act around the three questions | H1–H6, A1–A3 |
| 6 | Merge tools, then Prepare and Neighbors | N4, N6, N7, sections 4 and 7 |
| 7 | Test with people | 5 residents, including 2 older adults and 1 non-English reader, on their own phones: find the alert, add a person, check a rumor. |

There are no automated tests, so take before-and-after screenshots at 375px and 1280px, both themes, for each step.

## Not checked

Real phones, screen readers, a full keyboard pass, 200% zoom, the five non-English languages, signed-in and live Supabase community flows, the full 11-step demo tour, microphone and speech, notifications firing, installed-app and offline behaviour, `/drive/[id]` in dark theme, contrast on Neighbors (beyond the visible dark-theme failure), landing, onboarding and dialogs, and the quality of real AI answers. No user research was done; priorities are expert judgement.
