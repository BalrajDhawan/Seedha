# Roadmap

**In short:** the first version (the "MVP") is being finished and tested on real phones. After a public test
(beta), the next steps depend on what people use. Dates are not promised — this is a one-person,
free and open-source project. The full requirements are in `docs/PRD.md`; progress is in `docs/STATUS.md`.

## Now — MVP (milestones M0–M9)

| | Milestone | State |
|---|---|---|
| M0 | Foundations: the Android "eyes and hands", practice app, pretend-phone tests | done |
| M1 | Accounts (Google / e-mail), consent, export and delete my data, privacy policy | done |
| M2 | Phone setup guide (permissions, battery tips per phone maker), sample commands, large text | done |
| M3 | Choose your AI: Gemini, OpenAI or Claude with your own key; "Continue with ChatGPT" (off until tested) | done |
| M4 | The assistant: quick actions (YouTube, WhatsApp, calls, maps, alarms…) and the full see-and-tap loop | done |
| M5 | Safety: ask first or fully automatic, only the people you named, never payments, never passwords | done |
| M6 | Voice and chat: speak a command, replies read aloud, quick launch | done |
| M7 | Usage numbers on your phone, anonymous analytics, crash reports | done |
| M8 | Over-the-air updates, release process | done |
| M9 | Open-source readiness: licence, checks on every change, "What we collect", About screen | in review |

Then: testing on real phones (Pixel first, then Samsung, Xiaomi and Oppo, whose battery savers are strict),
fixing what they find, and making the repository public with official releases.

## Next — after the beta shows people use it (Phase 2)

- Hindi and Punjabi everywhere (screens and spoken replies).
- Routines ("every morning at 7, read my unread WhatsApp messages").
- Optional focus guard: gently block feed screens (Reels, Shorts).
- "What did I miss?" — reading notifications.
- Remembering preferences (favourite contacts, creators).
- Understanding screenshots for apps with poor accessibility labels.
- Elder mode: simpler home, emergency contacts, family can see task history (with consent).
- More contributors: good-first-issue labels, an easy format for new quick actions.
- A store listing, if Google's rules allow it; otherwise official downloads stay on GitHub Releases.

## Later (Phase 3)

- A limited iPhone version (shortcuts and links — iOS does not allow controlling other apps).
- Android's official app functions for agents, when available (faster and safer than tapping).
- A small on-device AI for simple commands (more private, no AI cost).

## Not planned

Paying or buying anything automatically (payments are paused for safety) and reading notifications in the
background without being asked.

## Pricing

The app is free in the current plan, with no pricing, plans or credits. Whether there will ever be a paid
option is the maintainer's decision and is not part of this roadmap (the requirements keep it for a much later
phase, `docs/PRD.md` "Phase 4–5"). The code stays open source either way.

Ideas welcome: open an issue with the "Idea or request" form.
