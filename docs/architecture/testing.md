# Testing

**In short:** Everything that can be tested without a phone is tested in the cloud on every round: unit tests, a "pretend phone" that the real agent loop taps through, Kotlin tests for the native code, UI tests on the web version of the app, and database security tests. At checkpoints the owner runs a short checklist on his real phone and sends a debug report.

## How to run (cloud)
| What | Command | M0 count |
|---|---|---|
| Type-check | `npx tsc --noEmit` | — |
| Lint | `npm run lint` (ESLint, 0 warnings allowed) | — |
| Unit + harness | `npm test` (Jest projects `unit` and `harness`) | 132 unit + 33 harness (M2) |
| Web UI | `npm run test:web` (exports the web build, serves it, runs Playwright with system Chrome) | 35 (M2) |
| Kotlin (JVM) | `cd android && ./gradlew :seedha-agent:testDebugUnitTest` (after `npm run prebuild:android`) | 25 (M2) |
| Native compile | `./gradlew :seedha-agent:compileDebugKotlin`; full app `:app:assembleDebug`; sandbox `cd sandbox-target-app/android && ./gradlew :app:assembleDebug` | — |
| Database / RLS | `npm run test:db` (needs Docker) | 7 + 50 checks |
| Edge Functions type-check | `npm run check:functions` (Deno) | — |

First run in a fresh VM: `scripts/cloud-setup.sh` (Android SDK, JDK 17, Maven mirror), then `npm ci`.

## Phone simulator harness (`tests/harness/`)
- `fixtures/*.json`: screens in the exact compact format the native module emits — the sandbox app (ids match the real sandbox layouts), plus hand-made YouTube search/results/player, WhatsApp chat list/chat, Gmail inbox, Settings main/display, and a launcher.
- `transitions.json`: what each tap / submit / back does (`tap:#id`, `tap:<text>`, `submit:#id`).
- `simulator.ts`: `SimulatedPhone` implements the same `AgentDevice` interface as the real phone. Typing changes the field text on later reads; password fields refuse typing (mirrors the native guard); every action is recorded in `history`.
- `runner.ts` + `scenarios/`: run the real loop with `ScriptedProvider`. M3/M4 add a live-Gemini mode (needs `GEMINI_API_KEY`).
- Gate: scripted scenarios must pass 100%.

## Web UI tests (`e2e/web/`)
Playwright against `APP_VARIANT=development expo export -p web` (without `APP_VARIANT` the config fails closed to production and the Debug screen is unreachable); the native module is mocked. The web build points at a fake backend (`https://backend.test`); `e2e/web/fakeBackend.ts` answers Auth, PostgREST and Edge Function calls inside the browser and records what the app sent. Covers: sign-in (email code, wrong code, full Google PKCE round trip with S256 verifier check, tokens in the URL ignored, emailed sign-in link → `/auth-callback`, bad link shows an error), session surviving reload, sign out, consent (cannot skip, recorded with version, re-asked for a new version, save error), privacy policy/terms, export download, delete account (needs DELETE, wipes local storage), remote config version, service OFF on web, 7 taps → Debug. M2 (`permissions.spec.ts`): checklist after consent with real ✓/✗, home locked during setup, buttons open the right Android screen, state re-checked on return (simulated `visibilitychange`), OEM tips for five makers, tasks blocked until Accessibility is on, checklist reachable from Settings, three sample commands fill the command box, large text / high contrast / voice-first saved across reloads. The mock is steered with `window.__PHONE_AGENT_MOCK__` (see `native-module.md`). `signIn()` walks a new user through setup ("Skip for now" → sample commands → home).

## Phone (`../qa/PHONE-CHECKLIST.md`)
Checkpoint 1: install both APKs, enable Accessibility, run the 6-step demo, STOP test, AGT-9 background test, send a debug report. M2 section: phone setup checklist with the real permissions (needs the next APK — new native code).

## Laptop later
Maestro flows in `e2e/` and the emulator matrix — not run in the cloud phase.
