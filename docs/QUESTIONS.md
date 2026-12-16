# Open questions for the owner

Add a question here when a requirement is unclear or impossible. Keep working on everything else.

| # | Date | Requirement | Question | Answer |
|---|---|---|---|---|
| 1 | 2026-12-16 | FOCUS-2 | PRD says "Phase 2 if not trivial". We will try it in M4 and defer to Phase 2 if it needs more than a small change. OK? || OK (owner, 2026-12-17): try it in M4; defer to Phase 2 if more than a small change. |
| 2 | 2026-12-17 | PRIV-3 | The privacy policy and terms in `docs/legal/` are **drafts** written by Claude (covering India DPDP, EU GDPR, US basics). Please review them (ideally with a lawyer) before public release. What contact email should they show? (It goes in `contactEmail` in `src/brand.ts`; the app fills it into both texts.) || Owner reviewed drafts 2026-12-17 and asked for edits (see DECISIONS/STATUS); still drafts until a lawyer review before public release. Contact email: the owner's address (set in `src/brand.ts`). |
| 3 | 2026-12-17 | PRIV-3 | PRD asks for the policy "on the website" too. There is no website yet; the texts are in the repo (`docs/legal/`) and in the app. OK to publish them on GitHub Pages / the landing page later (M9 or launch)? || Yes (owner, 2026-12-17): publish on GitHub Pages / landing page at M9 or launch. |
| 4 | 2026-12-17 | ONB-1 / PRIV-3 | Minimum age: the draft says 18 in India and 16 in the EU (DPDP requires parental consent under 18). OK? || Yes (owner, 2026-12-17): 18 in India, 16 in the EU, as drafted. |
| 5 | 2026-12-17 | PRIV-4 / CMD-2 | The "voice-first home screen" option is built (big mic button first) but **off by default**, because voice recognition only arrives in M6. Should it be **on by default** once voice works (M6)? | Answered 2026-12-17 by the session watcher on the owner's behalf: keep voice-first home ("tap to speak first") **off by default** once voice works; offer it as an option during onboarding and in Settings. The owner may revisit after phone tests. |
