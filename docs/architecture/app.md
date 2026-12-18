# The app (Expo)

**In short:** The app is built with Expo (React Native) and TypeScript. Screens live in `src/app/` (one file per screen). When it opens, it loads settings from the server (remote config) and checks whether you are signed in and have agreed to the consent screen; until both are true, only the sign-in, consent, settings and legal pages can be reached. A new user then goes through phone setup (permission checklist) and three sample commands before reaching home (M2). Text size, contrast and a voice-first home are the app's own accessibility settings. Since M6 the home screen is a **chat**: you type or speak a command, see each task's status and short result, hear replies read aloud if you spoke, and answer the assistant's questions in the same place. Everything here is JavaScript, so it can be updated over the air (M8: the app downloads new code in the background and uses it at the next launch — never mid-task); the microphone, text-to-speech and quick-launch pieces it calls are in the native module. Since M8 an installed version that the server marks as too old shows a blocking "Update needed" screen (privacy actions stay reachable), and a recommended newer version shows a banner.

## Screens (`src/app/`)
| Route | Screen | Requirement |
|---|---|---|
| `/sign-in` | Continue with Google, or email me a code → enter code | ONB-1 |
| `/auth-callback` | Landing page for Google and emailed sign-in links (`phoneagent://auth-callback?code=…`): finishes the PKCE exchange, shows an error instead of spinning if the link is bad | ONB-1 |
| `/consent` | What the agent sees, where it goes, what is stored; "I understand and agree" (cannot skip) | ONB-3 |
| `/permissions` | Phone setup: five steps with live ✓/✗ (restricted settings, Accessibility, microphone, notifications, battery + phone-maker tips). First-run: "Continue"/"Skip for now" → `/tutorial`. Later: Settings → Phone setup | ONB-2 |
| `/tutorial` | Three safe sample commands (U1, U6, U4); "Try this" finishes setup and fills the home command box | ONB-4 |
| `/` | Home = **chat** (M6): setup banner while Accessibility is off; the chat (your command with 🎤 if spoken and ↩ if it answered a question, ✓/✗/■/?, the assistant's reply; newest 5, "Show older" up to 20; on the phone only); the running task with "Step 4/25 · …"; command box + **Start** (or **Send answer** while a question waits, with "Start a new task instead") + **mic button** (tap to talk / hold to talk; text-first or voice-first layout); links to sample commands, AI connection and voice settings; accessibility status, practice demo (M0) | CMD-1/2/3/5, ONB-2, PRIV-4, AGT-2/7 |
| `/voice` | Voice and quick launch (M6): language I speak (English, Hindi, Punjabi if the phone has it), read replies aloud (when I speak / always / never, "Hear an example"), "Add to home screen", "Ask <app>" notification switch, long-press home (digital assistant) status + link to the phone's setting. Saved on the phone (`prefs.voice.v1`) | CMD-2/3/4 |
| `/ask` | Deep link `phoneagent://ask…`. Only the app's own links (per-install token `t=` from its shortcuts / notification, `a=` from long-press home) make home listen; any other link (another app, a web page) just opens the chat with the keyboard. The decision is passed in memory (`src/voice/entry.ts`), home only gets a `listen` nonce | CMD-4 |
| `/display` | Text and display: large text, high contrast, voice-first home (saved on the phone) | PRIV-4 |
| `/safety` | Safety (M5): Ask first / Fully automatic for messages, calls, deleting; Undo countdown on/off; the always-on limits; your own payment / blocked apps (Play Store link or package name). Saved on the phone (`safety.settings.v1`) | SAFE-1, SAFE-3 |
| `/activity` | Activity log (M5): every action of the last 50 tasks, on the phone only; clear button | SAFE-6 |
| `/usage` | My usage (M7): Today / Last 7 days / All time — tasks (done), AI tokens read / written, per AI provider and model, "Estimated AI provider cost" from the remote price table, and a note that this is only what the user's AI provider may charge — the app is free. Counted on the phone (`usage.book.v1`) | USE-2 |
| `/settings` | **App updates** card (M8: build number · channel · running update id · runtime; status; "Check for updates"; "Restart now to use it" when an update is downloaded and no task runs), Account (email, sign out), Usage (My usage, M7), Phone and display (phone setup, sample commands, text and display), Privacy (export, **"Help improve: share my commands" switch** (M7, off by default; saved in `profiles.share_command_text` + a `command_text` consent record), delete, policy, terms), version line (7 taps → Debug in dev/preview) | ONB-2, ONB-4, PRIV-1..4, USE-2, ANL-1 |
| `/collect` | **What we collect** (M9): exactly what usage numbers and crash reports contain (`src/analytics/whatWeCollect.ts`), what is always kept, what is never collected; **one switch** "Send usage numbers and crash reports" (off stops crash reports and clears the queue at once). From Settings → Privacy and from the consent screen; reachable before consent, during setup, signed out (information only) and while "Update needed" shows | OSS-7 |
| `/about` | **About** (M9): version / build / profile, the official signing-certificate fingerprint (`brand.officialSigningCertSha256`, "Not published yet" while null) next to the one this copy is signed with (native `getSigningCertSha256`), Match / Different, official download places, how to check an APK's SHA-256, licence + source link. From Settings | OSS-4 |
| `/delete-account` | Explains what is deleted, type DELETE, deletes server + phone data | PRIV-1 |
| `/legal/privacy`, `/legal/terms` | Policy and terms from `docs/legal/*.md` | PRIV-3 |
| `/debug` | Hidden Debug screen (dev/preview builds only) | M0 tooling |
| `/update-needed` | **Update needed** (M8): this installed build is below the server's `min_native_version`. "Download the new version" (validated https link from remote config, else the official releases page), the build numbers, and the privacy actions that are never locked: export my data, delete my account (signed in), privacy policy, terms | UPD-2, PRIV-1..3 |

## Navigation gate (`src/backend/gate.ts`, applied in `src/app/_layout.tsx`)
| State | Allowed | Otherwise |
|---|---|---|
| **Installed build below `min_native_version` (M8, checked first)** | update-needed, legal, debug, about, collect; delete-account when signed in | → `/update-needed` |
| Not blocked, on `/update-needed` | — | → `/` |
| Session still loading | — | loading cover |
| Signed out | sign-in, auth-callback, settings, debug, legal, collect, about | → `/sign-in` |
| Signed in, consent unknown (loading) | consent, legal, settings, debug, delete-account, collect, about | loading cover |
| Signed in, consent needed / check failed | same as above | → `/consent` |
| Signed in + consent given, setup flag loading | permissions, tutorial, display, voice, safety, activity, usage, ai, ai-help, settings, legal, debug, delete-account, collect, about | loading cover |
| Signed in + consent given, setup not finished | same as above (home is NOT reachable) | → `/permissions` |
| Signed in + consent given + setup finished | everything | sign-in / consent / auth-callback → `/` |

Settings stays reachable while signed out so the Debug screen (phone checkpoints) works before sign-in.

"Setup finished" (`src/onboarding/SetupProvider.tsx`, AsyncStorage key `onboarding.setup.v1`) only means the user has seen the checklist and the sample commands; it does **not** unlock tasks. Tasks are blocked by the agent loop itself until Accessibility is on (below). Deleting the account resets it.

## Permission setup (ONB-2, `src/permissions/`)
- **Real state, not a guess:** `usePermissionStates()` reads `getPermissionStates()` from the native module on open, every time the app returns to the foreground (the user just changed something in Android Settings), when the accessibility service connects/disconnects, and on "Check again".
- `checklist.ts` (pure, unit-tested) turns the raw state into five steps (`done` ✓, `todo` ✗, `not_needed` ✓ "not needed on this phone", `unknown` ?). Accessibility counts only if it is switched on **and** Android has started it. Restricted settings is "not needed" before Android 13 and "done" once Accessibility is on; it is never a false ✓ on Android 15+ (see `native-module.md`). The Battery ✓ for Xiaomi/Oppo/Realme/Vivo/Samsung/OnePlus adds "Also check the extra steps below", because Android's battery setting does not cover their own restrictions. `canStartAgentTask()` = Accessibility on.
- `copy.ts` — plain-language title, reason, steps and button per step (app name from `src/brand.ts`). The restricted-settings step explains App info → ⋮ → Allow restricted settings, and the Android 15 order (try Accessibility once first).
- `oem.ts` — phone-maker battery tips keyed by `Build.MANUFACTURER` / `Build.BRAND`: Xiaomi/Redmi/POCO, Oppo/Realme, Vivo/iQOO, Samsung, OnePlus, and a general fallback; plus a list of the maker's own settings screens to try ("Open the phone maker's settings"), falling back to App info.
- `actions.ts` — what each button does: Accessibility settings, App info, microphone and notification runtime dialogs (falling back to the settings page after "Don't ask again"), the system "run in background" dialog.
- **Tasks blocked in code:** `runAgent` asks the device `isReady()` (required on every device, so a wrapper cannot drop it) before the first step; the native device answers `isServiceEnabled()`. If false the task ends at once with `PERMISSION_MISSING` — no screen read, no AI call. The home screen also checks and shows a banner, but the loop check is the one that counts.

## Text and display (PRIV-4, `src/ui/`)
- `theme.ts` — `makeTheme({largeText, highContrast, voiceFirst})` builds colours and styles. Normal theme: every text pair ≥ 4.5:1 (WCAG AA) — buttons/links use `#1967d2`, a darker shade of the brand blue. Large text ×1.3 on every font and taller buttons (min 60 dp, normal 48 dp). High contrast: black on white, dark blue buttons, 2 px borders, underlined links — every pair ≥ 7:1 (WCAG AAA, unit-tested).
- `AppearanceProvider.tsx` — loads/saves the choices (AsyncStorage `prefs.appearance.v1`); screens call `useTheme()`. The phone's own font size still applies on top.
- Voice-first home: the big "Tap to speak" button comes first and the text box second. **Off by default** (QUESTIONS 5); offered as a switch on the first-run sample-commands screen and in Settings → Text and display (`PrefSwitch.tsx`, same setting). Since M6 the button really listens (below).

## Chat, voice and quick launch (M6, `src/chat/`, `src/voice/`)
- **Chat (CMD-1, `src/chat/thread.ts`):** the same on-phone history as before (`src/agent/history.ts`, last 50, wiped with the account, never screen contents) shown as turns, oldest first. Each item now also records `via` (typed / spoken), `answerTo` and `task` (the first command and the questions / answers so far).
- **Voice (CMD-2, `src/voice/useVoiceInput.ts`, `micGesture.ts`):** one mic button. Press = start listening (the phone's own recogniser, language from settings); release after 450 ms = hold-to-talk (stop); a short press = tap-to-talk (stops on silence or a second tap); a press without press-in (TalkBack double-tap) is a tap. No microphone permission → Android's dialog, then "Allow the microphone first …". The words heard so far show as "Heard: …". The final text fills the box and is sent through the same `send()` as typed text — every safety rule applies unchanged. If any action kind is Fully automatic, or the listening came from long-press home, it first shows "Heard: … [Start] [Cancel]" (QUESTIONS 18b). The mic does nothing while a task runs. The tutorial's sample command is handed over in memory (`setPrefill`), never as a link parameter. Plain messages for every recogniser problem (`speechErrors.ts`).
- **Spoken replies (CMD-3, `speakable.ts`, `speak.ts`):** after a task (or a notice such as "Connect an AI first") the reply is read aloud when "Read replies aloud" says so — by default only for spoken commands. Money sentences and codes are never spoken.
- **Questions (CMD-5):** when a task ends with a question, the app is brought to the front, the question shows highlighted (and is read aloud after a spoken command), and the next message is the answer (`planRun`): the same task runs again with the question and answer. "Start a new task instead" or 30 minutes make the next message a new command; at most 3 questions per task.
- **Quick launch (CMD-4, `launch.ts`):** at every launch the root layout sets the long-press shortcuts and shows / hides the "Ask <app>" notification to match the setting; `/ask` receives the links. Deleting the account hides the notification.

## Accounts (`src/backend/`)
- `supabase.ts` — one client from `EXPO_PUBLIC_SUPABASE_URL` + `EXPO_PUBLIC_SUPABASE_ANON_KEY`, **PKCE flow** (`flowType: 'pkce'`). The session is stored in AsyncStorage, so it **survives app restarts**. Without these env vars the sign-in screen says the build has no account server.
- `cryptoPolyfill.ts` — imported first by `supabase.ts`: gives Hermes `crypto.getRandomValues` and `crypto.subtle.digest('SHA-256')` from `expo-crypto`, so PKCE uses the S256 challenge. No-op in browsers.
- `autoRefresh.ts` — token auto-refresh runs only while the app is in the foreground and restarts on resume (Android pauses JS timers in the background).
- `auth.ts` — email one-time code or link (`signInWithOtp` with `emailRedirectTo`, `verifyOtp` for 6-digit codes; 6–10 digits accepted), validation, plain-language error messages. `parseAuthCallback` accepts only a PKCE `code` (+ `sb_flow_id`) or an `error` and **refuses redirects carrying tokens**; `completeOAuthRedirect` exchanges each code once.
- `redirect.ts` — `authRedirectUrl()`: `phoneagent://auth-callback` on Android, `<origin>/auth-callback` on web. Used by Google sign-in and as `emailRedirectTo` for emailed links.
- `googleSignIn.ts` — "Continue with Google": Supabase OAuth with PKCE in the browser. Android: Custom Tab via `expo-web-browser` → `phoneagent://auth-callback?code=…` → `exchangeCodeForSession` (the verifier never leaves the app, so an app that hijacks the scheme gets nothing usable). Web: the page redirects and supabase-js exchanges the code itself.
- `AuthProvider.tsx` — session + consent state (per user id) + `acceptConsent`, `signOut`. Registers the device (`devices` upsert, random install id) after sign-in.
- `consent.ts` — `CONSENT_VERSION` (bump to ask everyone again), `needsConsent`, append-only `recordConsent`.
- `account.ts` — export (`export_my_data` RPC), delete (`delete-account` function, then local sign-out and `wipeLocalData`: AsyncStorage, registered wipers such as secure-store keys from M3, the log, and native data via `clearLocalData()` — screen buffer and saved AGT-9 results).
- `shareExport.ts` — web: file download; Android: share sheet with the JSON.
- `privacyChoices.ts` (M7) — load / set "Help improve" (`profiles.share_command_text`; each change also appends a `command_text` consent row).

## Usage, analytics, crash reports (M7, `src/usage/`, `src/analytics/`, `src/crash/`)
- The root layout binds the account's saved switches to the signed-in user (`bindAnalyticsUser`, M9) and calls `syncCrashReporting()` whenever consent or the switches change (Sentry, only with `EXPO_PUBLIC_SENTRY_DSN`, only after consent and while analytics is known to be on) and `startAnalytics()` (sends queued rows at launch, when the app comes to the front and after sign-in).
- Home wraps each task in `startTaskTracking(...)`: a "running" row now; at the end the phone's usage book (My usage) and the finished task row + one row per AI call. Fire-and-forget: nothing here can delay or fail a task.
- Setup funnel steps are reported once per account by `usePermissionStates` (each ✓), the checklist screen, `SetupProvider.markDone` and home (an AI is connected).
- M9 (OSS-7): "What we collect" (`/collect`) has the one analytics switch; off acts on the phone first (`src/analytics/switch.ts`). Builds made with `EXPO_PUBLIC_ANALYTICS=off` send nothing.
- Details and what is never sent: `analytics.md`.

## AI connection (M3, `src/ai/`, `src/app/ai.tsx`)
- `AiConnectionProvider.tsx` (inside the root layout): chosen provider, model per provider, which keys are saved (as masks only), ChatGPT sign-in state; actions save/remove key, pick model, test, sign in/out; `active()` gives the provider + model for a run.
- Screens: `ai.tsx` (Settings → AI connection, and the "Connect an AI" link on home), `ai-help/[provider].tsx` (walkthrough). Both reachable during first-run setup too.
- Home: Start runs the command as a task with the connected AI (M4, `src/agent/task.ts`; see `agent.md`); without an AI it says "Connect an AI first". "Practice with your AI" runs the practice task with the real AI, fenced to the practice app.
- Details: `ai-providers.md`.

## Remote config (`src/config/`)
- `remoteConfigDefaults.ts` — built-in values (same as the database seed).
- `remoteConfig.ts` — `RemoteConfigClient`: loads the cached copy, fetches `GET /functions/v1/remote-config` at launch and every **15 minutes** (plus when the app returns after 15+ minutes), sends `If-None-Match` so unchanged config costs a 304, caches in AsyncStorage, validates every key (bad values fall back to defaults; limits are clamped so they can be changed but never removed). M3 keys: `default_models`, `model_options` (model ids validated), `siwc` (ChatGPT sign-in endpoints — accepted only on `auth.openai.com` / `api.openai.com` over https). M7: `price_table` (AI provider token prices for the My usage estimate, validated price by price over rough defaults, `src/usage/prices.ts`). M8: `min_native_version` / `recommended_native_version` (whole numbers 0–100,000, else ignored), `update_download_url` (plain https, no user-info part, ≤ 500 characters, else the built-in official link), `critical_updates` (`{beta, production}`: ISO time or null). Network errors keep the current config.
- `RemoteConfigProvider.tsx` — React context; `useRemoteConfig()`. Settings shows the version in use.

## Over-the-air updates and the native update gate (M8, `src/updates/`)
Plain words: the app checks for new JavaScript in the background and uses it the next time it is opened; an
urgent ("critical") update is installed right away after a 3-second notice, but only when no task is running
and the app is on screen. A server setting can mark an installed APK as too old (blocking screen) or as worth
updating (banner). Owner's steps: `../RELEASE.md`; how the pieces fit: `release.md`.

- `controller.ts` — `UpdateController` (UPD-1): checks at launch (5 s after start), when the app comes to the front (at most every 30 minutes) and from Settings; never while a task runs (`src/agent/busy.ts`: the agent loop, the home-screen run incl. saving the result, and the AGT-9 tests mark themselves busy). A normal update is downloaded and used at the next launch; a critical one waits for idle + foreground, shows the notice (root layout, `critical-update-notice`), re-checks that no task started during the notice, then `reloadAsync()`. Off (no-op) in development builds, on the web and in tests.
- `critical.ts` — what "critical" means: remote config `critical_updates.<channel>` is an ISO time; an update published at or after it is critical for a phone whose running code is older (a roll back counts under the same marker). Kept out of the update itself because the app config is part of the fingerprint (UPD-3).
- `expoUpdatesApi.ts` — the real `expo-updates` module behind a small interface (loaded lazily; null on web / development / when disabled).
- `nativeGate.ts` — UPD-2: installed build number (Android `versionCode`, read with `expo-application`'s `nativeBuildVersion` into `buildInfo.nativeBuild`) vs `min_native_version` → block, vs `recommended_native_version` → banner. Fail-safe: unknown build number, development builds and the built-in config (1 / 1) never block; a typo above 100,000 is ignored by the config validator.
- `UpdatesProvider.tsx` — context for the gate, the banner ("Not now" saved per recommended build, `updates.banner_dismissed.v1`) and the Settings card; feeds `nativeUpdateNeeded` into the navigation gate. Web UI tests can pretend a build number through the native mock (`nativeBuild`, web + debug builds only).
- `UpdateBanner.tsx` (home), `text.ts` (Settings wording), `src/app/update-needed.tsx`.

## Legal texts
`docs/legal/privacy-policy.md` and `terms.md` are the source. `npm run legal:build` copies them into `src/legal/texts.generated.ts`; a unit test fails if they differ. `src/legal/markdown.ts` renders headings, lists, tables and bold. `{{APP_NAME}}` and `{{CONTACT_EMAIL}}` come from `src/brand.ts`.
