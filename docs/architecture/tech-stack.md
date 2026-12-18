# Tech stack

**In short:** Expo (React Native) with TypeScript for the app, one Kotlin module for the Android-only parts, Supabase for the backend, and Jest / Playwright / Gradle / Postgres for tests. Everything is free at our scale. Versions below are what M0 installed (16 Dec 2026). M2 added no new libraries (permission checks use Android's own APIs and React Native's `PermissionsAndroid`). M3 added `expo-secure-store` (AI keys and ChatGPT tokens); the AI providers are called with plain `fetch` (no SDKs: smaller app, one code path for four providers). M4 added no libraries: quick actions use Android intents from the existing native module, and the confirmation UI is part of the existing STOP pill. M5 (safety, incl. the payments pause) added no libraries either: the guards are plain TypeScript and plain Kotlin, tested against shared TSV tables.

## App
| Library / tool | Version | Why | Cost |
|---|---|---|---|
| Expo SDK | 58.1 | Managed React Native, EAS builds, config plugins, over-the-air updates (M8) | Free plan |
| React Native | 0.88.2 | Required by Expo 58 | Free |
| React | 19.3 | — | Free |
| TypeScript | 6.0 (strict, `noUncheckedIndexedAccess`) | Type safety. 7.x was offered by npm but Expo tooling expects 6.x | Free |
| Expo Router | 58.1 | File-based screens in `src/app/` | Free |
| expo-dev-client | 58.0 | Development builds (not Expo Go) | Free |
| expo-build-properties | 58 | Sets `minSdkVersion` 28 | Free |
| expo-crypto | 58.0 | `getRandomValues` + SHA-256 for PKCE on Hermes | Free |
| expo-web-browser | 58.1 | "Continue with Google" and "Continue with ChatGPT" in a Custom Tab (PKCE) | Free |
| expo-secure-store | 58.0 | AI keys + ChatGPT tokens, encrypted with an Android Keystore key (AI-2). Native module → new APK | Free |
| expo-constants, expo-application, expo-device | 58 | Build profile, version, phone model for debug reports; M8: installed build number (versionCode) for the update gate | Free |
| expo-updates | 58.0 | M8 UPD-1/3: over-the-air JS updates from EAS Update on channels `beta` / `production`, runtime version = native fingerprint (`@expo/fingerprint`). Checked and applied from JS (`src/updates/`). Native module → new APK | EAS Update free plan (has a monthly-users limit; check expo.dev/pricing before the public beta) |
| @supabase/supabase-js | 2.120 | Backend client | Free |
| @react-native-async-storage/async-storage | 2.2 | Supabase login session storage; AGT-9 results; first-run setup flag and display preferences (M2). **Never** AI keys or tokens (those are in expo-secure-store) | Free |
| @sentry/react-native | 8.28 (Expo 58's pinned version) | ANL-3 crash reports, JS + native Android, only when the build has `EXPO_PUBLIC_SENTRY_DSN`; personal data scrubbed in `src/crash/scrub.ts`. Native module (autolinked) → new APK. The Sentry Expo config plugin (source-map upload) is not used yet | Sentry free plan (5k errors / month) |
| react-native-web, react-dom | 0.21 / 19.3 | Web build for UI tests | Free |

## AI services (called from the phone, paid by the user)
| Service | API | Cost to us |
|---|---|---|
| Google Gemini | `generateContent` v1beta, user's key (free tier available) | none |
| OpenAI | Responses API, user's key | none |
| Anthropic Claude | Messages API, user's key | none |
| ChatGPT plan | Responses API with the user's ChatGPT sign-in ("Sign in with ChatGPT" for open-source apps), off until proven | none |

## Native
| Piece | Version | Why |
|---|---|---|
| Kotlin | 2.2 (via React Native Gradle plugin) | Expo Modules API |
| Android Gradle Plugin | 9.2.1 | Required by RN 0.88 |
| Gradle | 9.4.1 (wrapper) | — |
| compileSdk / targetSdk / minSdk | 37 / 36 / 28 | RN defaults; minSdk from CLAUDE.md |
| JDK | 21 (build) + 17 (toolchain RN asks for) | — |
| Android `SpeechRecognizer` / `TextToSpeech` (M6) | platform APIs (no library) | CMD-2 voice commands and CMD-3 spoken replies with the phone's own engines: free, often offline, nothing to ship; English / Hindi / Punjabi where the phone has them |
| Android `ShortcutManager`, `RoleManager`, `ACTION_ASSIST` (M6) | platform APIs | CMD-4 long-press shortcuts, "Add to home screen", digital-assistant check and long-press-home entry |
| NDK | 27.1.12297006 | Needed to assemble the full app (C++ in RN / Expo) |

## Backend
| Piece | Version | Why | Cost |
|---|---|---|---|
| Supabase (Postgres 17, Auth, Edge Functions later) | hosted | Login, RLS, remote config | Free plan |
| supabase CLI | 3.6 | Migrations, function deploys | Free |
| Supabase Edge Functions (Deno 2) | — | `remote-config`, `delete-account` | Free plan |
| Deno | 2.9 (via `npx deno`) | Type-checks the Edge Functions | Free |

## Build & test
| Tool | Version | Use |
|---|---|---|
| eas-cli | 28.4 | Cloud APK builds |
| Jest + jest-expo | 30 / 58 | Unit + phone simulator harness |
| Playwright | 1.66 | UI tests on the Expo web build (system Chrome) |
| ESLint + eslint-config-expo | 9 / 58 | Lint (`--max-warnings=0`) |
| JUnit 4 | 4.13 | Kotlin JVM tests |
| supabase/postgres Docker image | 17.12 | Migration + RLS tests (`scripts/test-db.sh`) |
| rlespinasse/drawio-export Docker image | latest | Diagram PNG export |
| cross-env | 10.1 (dev) | M9: npm scripts that set variables work on Windows too |
| GitHub Actions | actions/checkout 7.0.1, setup-node 7.2.0, setup-java 6.3.0, gradle/actions 6.5.0 (all pinned to commit SHAs) | M9 OSS-3: PR checks (`.github/workflows/ci.yml`) — free for public repositories |
| CodeQL (github/codeql-action) | 4.39.7 | M9 OSS-3: code scanning of TypeScript and workflows |
| gitleaks Docker image | 8.30.1 (pinned by digest) | M9 OSS-5: secret scan in CI and `npm run scan:secrets` |
| Dependabot | — | M9 OSS-3: weekly update PRs (npm, Actions), monthly for the sandbox app's Gradle |
| actionlint Docker image | latest | M9: checks the workflow files (run by hand / by Claude, not in CI) |

## Sandbox practice app
Plain Android (Kotlin, platform views, **no libraries**), AGP 9.2.1, compileSdk 36. Built separately from `sandbox-target-app/android`.
