# Decisions (append-only)

Format: date · decision · why · alternatives considered. Never edit old entries — add a new one that supersedes.

## 2026-12-16 · Working branch for this cloud session
- **Decision:** M0 work is pushed to `claude/compassionate-cori-r3wwlb` instead of `m0-foundations`.
- **Why:** the cloud session is only allowed to push to its assigned branch.
- **Alternatives:** `m0-foundations` (CLAUDE.md default) — use once the owner permits.

## 2026-12-16 · AGT-9 loop location
- **Decision:** pending — decided by the M0 phone spike.
- **Default preference (CLAUDE.md):** loop in JS kept alive by the native foreground service; fall back to native Kotlin if JS doesn't survive 3 minutes in background.

## 2026-12-16 · AGT-9: both loop modes built, decision pending phone result
- **Decision:** pending phone result (checkpoint 1). M0 ships both modes behind the Debug screen's "AGT-9 background test": option B = JS loop (`src/debug/agt9.ts`) kept alive by `AgentForegroundService`; option A = native Kotlin loop (`NativeLoopTest.kt`). Each ticks every 2 s for 3 min, reading the screen, and reports ticks, longest gap and whether it survived (full duration, no stall > 10 s).
- **Why:** only a real phone can show whether Android pauses the JS thread in the background.
- **Design detail:** the JS loop waits with a native-timed `sleep()` instead of `setTimeout`, because React Native stops its JS timers when the app's activity is paused unless a headless task is running. A `setTimeout` counter runs alongside so the report shows whether plain JS timers were throttled. If option B survives, the real agent loop (M4) must also use native waits.
- **Alternatives:** Headless JS task service (more moving parts; keep as plan C if B fails but we still want JS).

## 2026-12-16 · Expo SDK 58, TypeScript 6
- **Decision:** Expo SDK 58.1 (latest stable on npm), React Native 0.88, TypeScript 6.0 (npm offered 7.x; Expo's template pins 6.x). TS 6 no longer auto-loads `@types/*`, so `tsconfig.json` lists `types: ["jest", "node"]`.
- **Alternatives:** TS 7 (native compiler) — revisit when Expo supports it.

## 2026-12-16 · Native module structure
- **Decision:** classic Expo Modules `ModuleDefinition` DSL (SDK 58 also has a newer annotation API; the DSL is still what most Expo modules use). Kotlin package `dev.balraj.phoneagent.core`, JS module name `PhoneAgentCore` — neutral names, no product name in identifiers (only the folder `modules/seedha-agent` keeps the name CLAUDE.md gives it).
- **Decision:** the config plugin (`modules/seedha-agent/plugin/withPhoneAgent.js`) writes all manifest entries, the accessibility XML and strings into the app at prebuild, as CLAUDE.md requires. The service label comes from `src/brand.ts`.
- **Decision:** foreground service type `specialUse` with a subtype explanation. Partial wake lock capped at 10 minutes.
- **Decision:** compaction rules live in pure Kotlin (`ScreenCompactor`) operating on `RawNode`, so they are unit-tested on the JVM; actions use a per-snapshot id (`sid`) so stale indexes are refused.
- **Alternatives:** declaring services in the library manifest (simpler, but contradicts CLAUDE.md); `dataSync` FGS type (6-hour cap on Android 15, wrong semantics).

## 2026-12-16 · New error category BLOCKED_ACTION
- **Decision:** add `BLOCKED_ACTION` to the typed error categories for actions refused by a native guard (M0: typing into a password field; M5: payment/send guards). `BLOCKED_APP` stays for whole-app blocks.
- **Why:** analytics (ANL-1) must tell "agent tried something forbidden" apart from "app is blocked".

## 2026-12-16 · Debug reports: allow-listed email, insert-only
- **Decision:** `public.debug_reports` accepts inserts only from signed-in users whose email is in `private.debug_reporters` (filled by the owner by hand), only for their own user id and only from development/preview builds. No select policy: reading happens in the Supabase dashboard. The Debug screen signs in with an email one-time code (supabase-js `signInWithOtp` / `verifyOtp`) and is unreachable in production builds (`extra.debugTools` false).
- **Why:** the anon key is public (open-source repo), so "any signed-in user" or anonymous sign-in would let strangers write screen data into our database.
- **Alternatives:** anonymous auth + rate limits (spam risk), service-role key in the app (never).

## 2026-12-16 · Sandbox practice app is plain Android
- **Decision:** `sandbox-target-app/` is a plain Kotlin Android app with no libraries (platform views only). EAS builds it as a debug-signed APK (`withoutCredentials`, `:app:assembleDebug`) from its own `eas.json`.
- **Why:** fast to build, and its accessibility tree is plain Android views with stable ids that match the harness fixtures.
- **Risk:** EAS Build documents React Native/Expo projects; a non-React-Native Gradle project is not explicitly documented. If EAS rejects it, fallback: build the APK in the cloud session with Gradle and attach it to a draft GitHub release the owner publishes (owner action).

## 2026-12-16 · Cloud build environment workarounds
- **Decision:** `scripts/cloud-setup.sh` also installs JDK 17 (React Native's Gradle plugin asks for a JDK 17 toolchain and Gradle cannot download one: `api.foojay.io` is blocked) and a Gradle init script that sends Maven Central requests to Google's Maven Central mirror (`maven-central.storage-download.googleapis.com`), because `repo.maven.apache.org` answered HTTP 429 to the shared cloud egress.
- **Decision:** database tests run on the plain `supabase/postgres` image (`scripts/test-db.sh`) because `supabase start` could not pull its other images here (Kong image blob host blocked, Docker Hub 429).

## 2026-12-16 · M0 round 2 review fixes
- **Decision:** the build profile fails closed. `app.config.ts` treats a missing or unknown profile as `production` (debug tools off). Development commands set `APP_VARIANT=development` explicitly (npm `start`/`android`/`web`/`prebuild:android`, Playwright web export). EAS sets `EAS_BUILD_PROFILE`; `eas.json` also sets `APP_VARIANT` per profile.
- **Why:** `expo export`, local release builds and (from M8) `eas update` evaluate the config without `EAS_BUILD_PROFILE`; the old default (`development`) would have shipped the Debug screen.
- **Decision:** STOP is a `StopSignal` that wakes native sleeps and `waitForChange`; the JS loop also aborts the provider's `AbortSignal` and races the AI call and waits against STOP. `AIProvider.complete` takes an optional `signal` (M3 providers must pass it to `fetch`).
- **Decision:** the native screen recorder is off by default and enabled from JS only when `debugTools` is true.
- **Decision:** the monochrome notification icon lives in the module's own `res/drawable` (merged into the app by Gradle, compile-checked via `R.drawable`), not written by the config plugin — simpler and type-safe. The plugin still owns manifest entries, the accessibility XML and strings.

## 2026-12-17 · M1 accounts & backend
- **Decision: Google sign-in through the browser (Supabase OAuth, implicit flow)** using `expo-web-browser` (Android Custom Tab → `phoneagent://auth-callback` → `setSession`). Needs only a Google *web* OAuth client configured in Supabase; no Google SDK, no SHA-1 fingerprint registration, works on web for tests.
  - **Alternatives:** native Google Sign-In (`@react-native-google-signin`, needs an Android OAuth client with the signing certificate's SHA-1, nicer one-tap UI). Can be added later; HUMAN-TODO already explains the Android client in case we switch. PKCE flow: needs a crypto polyfill on Hermes; revisit with M3's crypto needs.
- **Decision: there is no separate sign-up.** The first successful sign-in creates the account; a trigger on `auth.users` creates the profile.
- **Decision: consent is an append-only log** (`consents`: kind, version, accepted, timestamp; no update/delete for users). `CONSENT_VERSION` in `src/backend/consent.ts`; bumping it asks everyone again. The app's route gate blocks everything except consent, legal, settings, debug and delete-account until consent is given.
- **Decision: command text needs opt-in, enforced in the database.** `tasks.command_text` is cleared by a `before insert or update` trigger unless `profiles.share_command_text` is true (default false), whatever the client sends.
- **Decision: delete-account via Edge Function + cascade.** Every user table references `auth.users` with `on delete cascade`; the function only deletes the auth user (service role, inside Supabase). The app then signs out locally and wipes AsyncStorage, registered wipers (secure-store from M3), the log and the native screen buffer.
- **Decision: export via SQL function** `export_my_data()` (security invoker, so RLS scopes it to the caller); Android shares the JSON through the share sheet, web downloads a file.
- **Decision: remote config** is public-read (`remote_config` table + public `remote-config` function with ETag/304). The client validates every key against built-in defaults and clamps limits, so a bad server value can never remove safety limits. Fetch at launch, every 15 min, and on return after 15+ min.
- **Decision: Edge Function logic in `handler.ts`** (no Deno APIs, Jest-tested) with a thin Deno `index.ts` (type-checked with `deno check`). `supabase functions serve` could not run in the cloud VM (edge-runtime image unavailable).
- **Decision: legal texts live in `docs/legal/*.md`** (reviewed in the repo) and are bundled by `scripts/build-legal.js`; a unit test fails if the app copy is stale. They are DRAFTS (QUESTIONS.md).
- **Decision: Settings stays reachable before sign-in** so the Debug screen still works for phone checkpoints.

## 2026-12-17 · M1 round 2: Google sign-in uses PKCE (supersedes the implicit-flow decision above)
- **Decision:** supabase-js runs with `flowType: 'pkce'`. On Android, the redirect `phoneagent://auth-callback?code=…` carries only a one-time code; the app exchanges it with `exchangeCodeForSession(code, {flowId})`. The code verifier never leaves the app (it is stored by auth-js and sent only in the exchange request). `parseAuthCallback` accepts only `code` or `error` and **refuses any redirect that carries tokens** (implicit flow).
- **Why:** with the implicit flow, access and refresh tokens travel in a custom-scheme deep link; any Android app can register the same scheme and steal them (RFC 8252 §8.1; OAuth 2.1 drops the implicit grant). With PKCE a stolen code is useless without the verifier.
- **Crypto on Hermes:** `src/backend/cryptoPolyfill.ts` fills `crypto.getRandomValues` and `crypto.subtle.digest('SHA-256')` from `expo-crypto` (new native dependency, same APK cycle as expo-web-browser), so the challenge method is S256, not `plain`. Browsers keep their own WebCrypto.
- **Also:** token auto-refresh runs only while the app is in the foreground (`bindAutoRefresh`, Supabase's React Native guidance), restarting on resume.
- **Alternatives:** `react-native-get-random-values` (random only, no digest → `plain` challenge); native Google Sign-In (still possible later).

## 2026-12-17 · M1 round 2: privacy promises enforced
- Switching "Help improve" off deletes command text already stored (trigger on `profiles`), matching the privacy policy.
- `export_my_data()` now includes the account email and sign-in method(s), taken from the caller's own token.
- Account deletion also wipes native data (`clearLocalData()`: screen buffer + AGT-9 results in SharedPreferences `agent_debug`).

## 2026-12-17 · M1 closed (round 3); what changed after the PASS
- The M1 decisions above stand; M1 passed review in round 2. Round 3 only applies owner input and two small fixes.
- **Emailed sign-in links work (new):** the hosted project cannot edit email templates until custom SMTP is set up, so emails carry a link, not a code. The app now passes `emailRedirectTo` = `phoneagent://auth-callback` (web: `<origin>/auth-callback`), and a new `/auth-callback` screen finishes the PKCE code exchange. Each code is exchanged once (`completeOAuthRedirect` de-duplicates), because on Android the Google redirect can reach both the browser session and the route. The link only works on the phone that asked for it (the PKCE verifier lives there) — an accepted trade-off. `site_url` is not used by any normal flow; recommended value `phoneagent://auth-callback` (HUMAN-TODO 9).
- **Export includes the name and picture Google shares** (`user_metadata`), so the updated privacy policy stays true (PRIV-2).
- **Native AGT-9 test** stops its foreground service in a `finally`, guarded by a run counter so a cancelled older run cannot stop a newer one.
- **Owner input recorded:** server in Mumbai (ap-south-1); governing law India, courts at Bengaluru (consumer-law carve-out kept); the public contact email lives only in `src/brand.ts`. Legal texts stay DRAFT until a lawyer review before public release.

## 2026-12-17 · Supabase Site URL stays on http until there is a landing page
- **Decision:** Site URL stays `http://localhost:3000` (owner reverted a brief change to `phoneagent://auth-callback`). In M9, set it to the landing page's `https://` address. Never the app scheme.
- **Why:** flows the app didn't start (dashboard magic links, invites, email-change) fall back to the Site URL with tokens in the link; any app can register the `phoneagent://` scheme and catch them. The app always sends an allow-listed `redirect_to`, so normal sign-in never uses the Site URL.
- **Alternatives:** `phoneagent://auth-callback` (rejected, above); an Android App Link on a verified https domain (later, once a domain exists).

## After M1 merge · Hosted backend deployed through the Management API
- **Decision:** the 4 migrations were applied to the hosted project through the Supabase Management API's SQL endpoint (`POST /v1/projects/{ref}/database/query`, HTTPS), one transaction per file, and each was recorded in `supabase_migrations.schema_migrations` (version + name) so a later `supabase db push --remote` sees them as applied. Edge Functions were deployed with the CLI (`functions deploy --use-api --remote=<ref> --yes`).
- **Why:** the cloud sandbox only allows HTTPS through its proxy; `supabase db push` needs a direct Postgres connection on port 5432 (`*.pooler.supabase.com`), which is refused. Note the Supabase CLI v3 defaults to the *local* stack: hosted commands need `--remote`, and hosted changes need `--yes` in non-interactive runs.
- **Alternatives:** run `db push` from the owner's laptop (later); paste the SQL into the dashboard (manual, no history rows).
- **Also:** both EAS projects live on the owner's personal Expo account `balrajdhawan` (`owner` pinned in `app.config.ts` / `app.json`). The app's build-time `EXPO_PUBLIC_SUPABASE_*` values are EAS environment variables for `preview` and `development` (plain text; they are public by design). The sandbox got an (empty) `package-lock.json` because EAS Build requires a lockfile.

## 2026-12-17 · M2 permission setup (ONB-2, ONB-4, PRIV-4)
- **Decision: permission state is read by native code, decided in TypeScript.** `PermissionProbe.kt` reports raw facts (Accessibility switched on in Settings, service connected, restricted-settings AppOp, microphone, notifications incl. the user's switch, battery exemption, manufacturer/brand, SDK level) and opens system screens. The checklist rules, wording and phone-maker tips live in `src/permissions/` so they can change over the air. Pure Kotlin rules (`PermissionLogic`) are JVM-tested.
- **Decision: "tasks blocked until Accessibility is on" is enforced in the agent loop**, not only the UI: `runAgent` calls `device.isReady()` before step 1 and ends with `PERMISSION_MISSING` without reading the screen or calling the AI. The native actions also refuse with `PERMISSION_MISSING` when the service is not connected (M0). The home screen banner is a convenience.
- **Decision: Accessibility counts as on only when it is switched on in Settings AND Android has bound the service** (`instance != null`). Switched on but not bound shows ✗ with "turn it off and on again".
- **Decision: restricted settings detection via AppOps** (`unsafeCheckOpNoThrow("android:access_restricted_settings")`, Android 13+): `MODE_ALLOWED`/`MODE_DEFAULT` → allowed, anything else → restricted; op unknown → "?" and the instructions are shown anyway. Once Accessibility is on the step counts as done. Not yet verified on a real phone (Android 15 moved this into "enhanced confirmation"; the AppOp is expected to still reflect it) — checked at the next phone checkpoint.
- **Decision: battery exemption uses `ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS`** (new manifest permission `REQUEST_IGNORE_BATTERY_OPTIMIZATIONS`), falling back to the optimisation list and App info. Google Play restricts this permission to some app types; Play listing is not in the MVP (sideloaded APK), so it is fine now. If we list on Play, switch to `ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS` (no permission) — one-line change in `PermissionProbe`.
- **Decision: phone-maker settings screens are opened by explicit component name** from a list in `src/permissions/oem.ts` (generic native `openComponent`, catches "not found"/"not exported" and returns false; falls back to App info). Lists come from well-known Autostart/battery activities; phones vary, so tips text is always shown too.
- **Decision: microphone permission is added now (`RECORD_AUDIO`)** so the checklist can ask for it in M2; voice recognition itself is CMD-2 (M6).
- **Decision: first-run setup is stored per phone** (AsyncStorage `onboarding.setup.v1`), not per account, because permissions belong to the phone. Finishing setup never unlocks tasks by itself. "Delete my account" resets it.
- **Decision: PRIV-4 display settings are app-level and stored on the phone** (`prefs.appearance.v1`): large text ×1.3 (on top of the phone's font size) with 60 dp buttons; high contrast palette checked to ≥ 7:1 (WCAG AAA) by a unit test; voice-first home puts a large mic button first. All screens read `useTheme()`. Voice-first is **off by default** — see QUESTIONS 5 and the round 2 entry below.
- **Decision: web/Jest mock is steerable** through `globalThis.__PHONE_AGENT_MOCK__` (permissions + a list of opened screens) so Playwright can test real-state display and resume re-checks. The mock is only used when the native module is absent (never on a phone).
- **Alternatives:** react-native-permissions (extra native dependency, does not cover Accessibility, restricted settings or OEM screens); checking state only in JS via `PermissionsAndroid.check` (cannot see Accessibility, battery or the notification switch).

## 2026-12-17 · M2 round 2 (review fixes)
- **Decision (supersedes the MODE_DEFAULT part of the M2 AppOps entry): "Allow restricted settings" shows ✓ only for `MODE_ALLOWED`** (or once Accessibility is on). On Android 13–14 `MODE_DEFAULT` still counts as allowed (the op is set explicitly at install there, so DEFAULT does not mean "guarded"). On **Android 15+** `MODE_DEFAULT` means "decide from the install source" (enhanced confirmation), so we ask `PackageManager.getInstallSourceInfo()`: installer missing or not a known app store (browser download, file manager, package installer — our only channel) → **restricted (✗)**; known store or the lookup fails → **unknown (?)**. Never ✓. Chosen over "always unknown" because the sideloaded case is the normal one for us and ✗ gives a clear next step. Store list is in `PermissionLogic.STORE_INSTALLERS` (Play, Galaxy Store, Xiaomi, Oppo/Realme, Vivo, Huawei, Amazon). Phone checklist step 17 checks "never ✓ on a fresh install".
- **Decision: `AgentDevice.isReady()` is required** (was optional and a missing method counted as ready). A wrapper that forgets it now fails to compile instead of silently removing the Accessibility gate.
- **Decision: normal theme meets WCAG AA (≥ 4.5:1) for every text pair**, unit-tested on both the page and card backgrounds: buttons/links use `#1967d2` (a darker shade of the brand blue; `brand.primaryColor` `#208AEF` stays for icon/splash, it is only 3.5:1 with white text), "✗ Not yet" red is `#c5221f`.
- **Decision (QUESTIONS 5, answered by the session watcher on the owner's behalf): voice-first home stays off by default**, also after voice works in M6. It is offered as a switch on the first-run sample-commands screen ("How do you want to give commands?") and in Settings → Text and display (same setting). The owner may revisit after phone tests.
- **Also:** the Battery card shows "Also check the extra steps below" under ✓ for phone makers that restrict apps beyond Android's battery setting (Xiaomi, Oppo/Realme, Vivo, Samsung, OnePlus); tutorial says "no messages are sent, and nothing is deleted or bought" (the inbox text in U4 does go to the user's AI provider, as the consent screen says).

## 2026-12-18 · M3 AI connection (AI-1…AI-6)
- **Decision: providers are plain `fetch` calls, no vendor SDKs.** One small file per provider converts the neutral `messages/tools` to its API (Gemini `generateContent`, OpenAI Responses, Anthropic Messages) and back. **Why:** the SDKs are Node/browser-oriented, add size, and would give four different error/stream models; we need only one request type. **Alternatives:** official SDKs (rejected for size and Hermes compatibility risk).
- **Decision: providers return a `raw` blob for each assistant turn and get it back on the next request.** **Why:** Gemini 3 rejects function calls without their thought signature (seen live); Claude thinking blocks and OpenAI encrypted reasoning (with `store: false`) must also be replayed. The loop stores it opaquely; only the provider that made it reads it.
- **Decision: tool choice is forced where allowed** (Gemini `ANY`, OpenAI `required`), **`auto` for Claude** (newer Claude models return 400 on forced tool choice) plus a one-line "always call exactly one tool" rule appended to every system prompt.
- **Decision: new error category `AI_QUOTA`** (no credit / billing / quota used up), separate from `AI_RATE_LIMIT`. The DB check constraint on `tasks.failure_category` is widened in the M3 migration. Gemini 429s are always rate limits (its free tier says "exceeded your current quota" for per-minute/day limits).
- **Decision (carried-forward 3): a `TypeError` is a network error only if its message/cause looks like one** (offline, DNS, TLS, refused, timeout). Other TypeErrors are bugs → `UNKNOWN`. Providers also classify at the fetch call, so most errors arrive already typed.
- **Decision: request timeout 90 s per AI call.** Live Gemini calls from the sandbox took 10–45 s (one over 100 s); 60 s caused false network errors. STOP still ends a call at once. One automatic retry (after 1.5 s) for "provider busy" (5xx/529) and dropped connections; never for key, credit, rate-limit or timeout errors (Gemini returned "high demand" 503s during live tests).
- **Decision: keys and ChatGPT tokens live only in `expo-secure-store`** (Android Keystore-backed), chunked (values > 1800 chars split), memory-only on the web build. Settings (provider + model) are in AsyncStorage. A test proves no key reaches logs, debug reports, our backend, AsyncStorage, URLs or another provider. Account deletion wipes all secret names.
- **Decision: default models and picker lists come from remote config** (`default_models`, new `model_options`), validated as model ids; the user may also type another model id. Defaults: see QUESTIONS 7.
- **Decision: "Continue with ChatGPT" (AI-5) = authorization code + PKCE in a Chrome Custom Tab, redirect to a native one-shot HTTP listener on 127.0.0.1** (`awaitLoopbackCallback`, generic, JVM-tested with real sockets). It binds before the browser opens, checks method/Host/path/state, serves a script-free page, and times out after 10 min. A foreground notification keeps the process alive while the user is in the browser (another open-source Android client found the process froze otherwise). The OAuth logic (dynamic client registration, token checks, single-flight refresh, sign-out) is TypeScript (`src/ai/siwc/`), so it can be fixed over the air. Endpoints are remote config (`siwc`), accepted only on `auth.openai.com` / `api.openai.com` over https.
  - **Does it work on Android?** Not proven yet: built and tested with mocks only; the endpoints are assumptions (QUESTIONS 6) because OpenAI's docs could not be fetched from the sandbox. **It ships behind `siwc_enabled` = false**; API keys are the working path. To decide: PHONE-CHECKLIST section N with a ChatGPT Plus account; things to ask OpenAI are listed in QUESTIONS 6 (endpoint paths, revocation, fixed vs free port, default model).
  - **Alternatives:** custom-scheme redirect (`phoneagent://`) — not allowed by the flow and interceptable by other apps; Android App Link on https — needs a domain and OpenAI support.
- **Decision: "Practice with your AI" on home** runs the practice task with the user's real AI, fenced to the practice app (other apps blocked, Send/Pay/Buy/Delete taps blocked incl. Hindi words). **Why:** proves each provider end to end on the phone before the agent core (M4) and safety layer (M5) exist, without risk to real apps.

## 2026-12-18 · M3 round 2 (review fixes)
- **Decision: live AI tests are opt-in only** (`npm run test:live` → `LIVE_AI=1`, `jest.live.config.js`, `tests/live/*.live.test.ts`). `npm test` never calls a real AI, so it is repeatable even though cloud sessions always have `GEMINI_API_KEY`. Inside the live suite, provider-side 429 / 5xx / timeouts / dropped connections are logged as INCONCLUSIVE and the test stops without failing; wrong-key or protocol errors still fail, and the practice task must never tap Send in any case. **Why:** review MUST-1 — Gemini's rate limits made `npm test` red for reasons outside our code.
- **Decision: loopback listener handles each connection on its own short thread** (2 s read timeout, at most 16 at once) and sets `reuseAddress` before `bind`. **Why:** with one connection at a time and a 10 s timeout, any app could delay the real redirect by opening idle connections (review SHOULD-3).
- **Decision: practice run fails closed** on a tap index that is not in the latest screen (`ELEMENT_NOT_FOUND`).
- **Decision: error bodies are scrubbed of every credential we sent** (`scrubSecrets`: request header values; for the ChatGPT token endpoint the code, verifier and refresh token) before they are parsed into messages. Complements the pattern-based log redaction, which cannot know opaque token formats.
- **Decision: the network-error pattern is anchored** (TLS/SSL only with handshake/error words, certificate only with invalid/expired/verify words, Node's certificate error codes, "timed out" but not "timeout"), so a TypeError about a property named `tls` or `timeout` stays `UNKNOWN`.
- **Decision (QUESTIONS 8, answered by the session watcher on the owner's behalf): "Practice with your AI" is shown only in test builds** (development/preview, same switch as the Debug screen: `isAiPracticeVisible(buildInfo)`), hidden in release/production builds unless the PRD is updated. It is a checkpoint test tool; ordinary users get real tasks in M4.
- **Decision (QUESTIONS 7, answered by the session watcher on the owner's behalf): Gemini default model is `gemini-3.5-flash-lite`** (built-in default and the not-yet-deployed M3 migration seed, edited in place); `gemini-3.5-flash` stays in the picker. Live evidence: flash was rate-limited even on the one-call connection test, flash-lite passed all 3 live checks in 8 s. Live tests use the shipped default.
- **QUESTIONS 6 answered (same way): "Continue with ChatGPT" stays built but off** (`siwc_enabled` = false) until checked against OpenAI's own docs. No code change.
