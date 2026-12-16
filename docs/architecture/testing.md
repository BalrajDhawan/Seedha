# Testing

**In short:** Everything that can be tested without a phone is tested in the cloud on every round: unit tests, a "pretend phone" that the real agent loop taps through, Kotlin tests for the native code, UI tests on the web version of the app, and database security tests. At checkpoints the owner runs a short checklist on his real phone and sends a debug report.

## How to run (cloud)
| What | Command | M0 count |
|---|---|---|
| Type-check | `npx tsc --noEmit` | — |
| Lint | `npm run lint` (ESLint, 0 warnings allowed) | — |
| Unit + harness | `npm test` (Jest projects `unit` and `harness`) | 50 unit + 32 harness |
| Web UI | `npm run test:web` (exports the web build, serves it, runs Playwright with system Chrome) | 3 |
| Kotlin (JVM) | `cd android && ./gradlew :seedha-agent:testDebugUnitTest` (after `npm run prebuild:android`) | 19 |
| Native compile | `./gradlew :seedha-agent:compileDebugKotlin`; full app `:app:assembleDebug`; sandbox `cd sandbox-target-app/android && ./gradlew :app:assembleDebug` | — |
| Database / RLS | `scripts/test-db.sh` (needs Docker) | 7 checks |

First run in a fresh VM: `scripts/cloud-setup.sh` (Android SDK, JDK 17, Maven mirror), then `npm ci`.

## Phone simulator harness (`tests/harness/`)
- `fixtures/*.json`: screens in the exact compact format the native module emits — the sandbox app (ids match the real sandbox layouts), plus hand-made YouTube search/results/player, WhatsApp chat list/chat, Gmail inbox, Settings main/display, and a launcher.
- `transitions.json`: what each tap / submit / back does (`tap:#id`, `tap:<text>`, `submit:#id`).
- `simulator.ts`: `SimulatedPhone` implements the same `AgentDevice` interface as the real phone. Typing changes the field text on later reads; password fields refuse typing (mirrors the native guard); every action is recorded in `history`.
- `runner.ts` + `scenarios/`: run the real loop with `ScriptedProvider`. M3/M4 add a live-Gemini mode (needs `GEMINI_API_KEY`).
- Gate: scripted scenarios must pass 100%.

## Web UI tests (`e2e/web/`)
Playwright against `APP_VARIANT=development expo export -p web` (without `APP_VARIANT` the config fails closed to production and the Debug screen is unreachable); the native module is mocked. M0 covers: service shown OFF on web, 7 taps on Version opens Debug (6 do not), reporting disabled without backend config.

## Phone (`../qa/PHONE-CHECKLIST.md`)
Checkpoint 1: install both APKs, enable Accessibility, run the 6-step demo, STOP test, AGT-9 background test, send a debug report.

## Laptop later
Maestro flows in `e2e/` and the emulator matrix — not run in the cloud phase.
