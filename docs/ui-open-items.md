# Karl Knows: open UI/UX items

As of 2026-12-12. A full UI/UX review found 111 items; [PR 18](https://github.com/Claude-x-Tavily/KarlKnows/pull/18) fixed 103 of them. This lists what is left. The full review and fix log are in the git history (commit `87a8aea`).

## Partly fixed or unverified

- [ ] **Names in public rumor claims.** Phone numbers, emails and street addresses are removed before a claim is shown to others. Names are not.
- [ ] **Offline maps are untested.** Fonts are self-hosted and the service worker caches map files, but the worker only runs in a production build.
- [ ] **Some targets are small.** Source links are 32px high and links inside sentences are text-sized. The goal is 44px for controls.
- [ ] **Answer language tags.** `lang` is set on most answer blocks, not every one, so a screen reader may mispronounce the rest. The risk report's chosen-language answer has not been tried.
- [ ] **No pause button for motion.** Most motion stops by itself within a few seconds.
- [ ] **Emoji remain** in chat reactions and some simulated messages.
- [ ] **Long AI lists are cut.** Lists are capped at 5 and the extra items are hidden or dropped. The length of real AI summaries has not been checked.
- [ ] **Empty states** are not consistent: most say what to do next, some do not.

## Not tested

- [ ] Real phones
- [ ] Screen readers, a full keyboard pass and 200% zoom
- [ ] The five non-English languages
- [ ] Real AI results for most tools (plan, scam check, claim helper, Get help, check-on)
- [ ] Sign-in and live Supabase communities
- [ ] The 11-step demo tour in one run
- [ ] "Use my location", microphone, speech and notifications
- [ ] Offline use and the installed app
- [ ] Creating a drive

No user research has been done. A useful first round: 5 residents, including 2 older adults and 1 non-English reader, on their own phones. Ask them to find the alert, add a person and check a rumor.

## Known risks

- Personal details sent before PR 18 may remain in server logs, caches or the database.
- A drive's share link carries the organizer's name and story. The create form says so.
- There are no automated tests. Check changes with screenshots at 375px and 1280px in both themes.
