## What this changes

<!-- Plain words: what does the user (or the code) get? Link the issue: "Fixes #123". -->

## Requirement IDs

<!-- From docs/PRD.md, e.g. AGT-4, SAFE-2. "none" for chores. -->

## Native or over the air?

- [ ] `[ota]` — JavaScript / text only (can ship as an over-the-air update)
- [ ] `[native]` — changes Kotlin, the config plugin, `app.config.ts`, `src/brand.ts`, native packages or install hooks (needs a new APK)

## Checklist

- [ ] Every commit is signed off (`git commit -s`, see CONTRIBUTING.md)
- [ ] `npx tsc --noEmit`, `npm run lint` and `npm test` pass locally
- [ ] Tests added or updated (unit / phone simulator harness / web UI / Kotlin JVM / SQL)
- [ ] Safety rules (SAFE-1…6) are not weakened; if a guard changed, BOTH layers (TypeScript and Kotlin) and the shared tables in `tests/shared/` agree
- [ ] No secrets, keys, personal data or screen text in code, tests, logs or screenshots
- [ ] No pricing, payments, paywalls or credits
- [ ] The app's name is not hard-coded (it lives in `src/brand.ts`)
- [ ] Docs updated if behaviour changed (`docs/architecture/`, `docs/TRACEABILITY.md`)
