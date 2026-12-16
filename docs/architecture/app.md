# The app (Expo)

**In short:** The app is built with Expo (React Native) and TypeScript. Screens live in `src/app/` (one file per screen). When it opens, it loads settings from the server (remote config) and checks whether you are signed in and have agreed to the consent screen; until both are true, only the sign-in, consent, settings and legal pages can be reached. Everything here is JavaScript, so it can be updated over the air later (M8).

## Screens (`src/app/`)
| Route | Screen | Requirement |
|---|---|---|
| `/sign-in` | Continue with Google, or email me a code → enter code | ONB-1 |
| `/consent` | What the agent sees, where it goes, what is stored; "I understand and agree" (cannot skip) | ONB-3 |
| `/` | Home: accessibility status + practice demo (M0). The chat home comes in M6 | AGT groundwork |
| `/settings` | Account (email, sign out), Privacy (export, delete, policy, terms), version line (7 taps → Debug in dev/preview) | PRIV-1..3 |
| `/delete-account` | Explains what is deleted, type DELETE, deletes server + phone data | PRIV-1 |
| `/legal/privacy`, `/legal/terms` | Policy and terms from `docs/legal/*.md` | PRIV-3 |
| `/debug` | Hidden Debug screen (dev/preview builds only) | M0 tooling |

## Navigation gate (`src/backend/gate.ts`, applied in `src/app/_layout.tsx`)
| State | Allowed | Otherwise |
|---|---|---|
| Session still loading | — | loading cover |
| Signed out | sign-in, settings, debug, legal | → `/sign-in` |
| Signed in, consent unknown (loading) | consent, legal, settings, debug, delete-account | loading cover |
| Signed in, consent needed / check failed | same as above | → `/consent` |
| Signed in + consent given | everything | sign-in / consent → `/` |

Settings stays reachable while signed out so the Debug screen (phone checkpoints) works before sign-in.

## Accounts (`src/backend/`)
- `supabase.ts` — one client from `EXPO_PUBLIC_SUPABASE_URL` + `EXPO_PUBLIC_SUPABASE_ANON_KEY`. The session is stored in AsyncStorage, so it **survives app restarts**. Without these env vars the sign-in screen says the build has no account server.
- `auth.ts` — email one-time code (`signInWithOtp` / `verifyOtp`), validation, plain-language error messages, Google redirect parsing.
- `googleSignIn.ts` — "Continue with Google": Supabase OAuth in the browser (Android Custom Tab via `expo-web-browser`, returns to `phoneagent://auth-callback`; on web the page redirects).
- `AuthProvider.tsx` — session + consent state (per user id) + `acceptConsent`, `signOut`. Registers the device (`devices` upsert, random install id) after sign-in.
- `consent.ts` — `CONSENT_VERSION` (bump to ask everyone again), `needsConsent`, append-only `recordConsent`.
- `account.ts` — export (`export_my_data` RPC), delete (`delete-account` function, then local sign-out and `wipeLocalData`: AsyncStorage, registered wipers such as secure-store keys from M3, the log, the native screen buffer).
- `shareExport.ts` — web: file download; Android: share sheet with the JSON.

## Remote config (`src/config/`)
- `remoteConfigDefaults.ts` — built-in values (same as the database seed).
- `remoteConfig.ts` — `RemoteConfigClient`: loads the cached copy, fetches `GET /functions/v1/remote-config` at launch and every **15 minutes** (plus when the app returns after 15+ minutes), sends `If-None-Match` so unchanged config costs a 304, caches in AsyncStorage, validates every key (bad values fall back to defaults; limits are clamped so they can be changed but never removed). Network errors keep the current config.
- `RemoteConfigProvider.tsx` — React context; `useRemoteConfig()`. Settings shows the version in use.

## Legal texts
`docs/legal/privacy-policy.md` and `terms.md` are the source. `npm run legal:build` copies them into `src/legal/texts.generated.ts`; a unit test fails if they differ. `src/legal/markdown.ts` renders headings, lists, tables and bold. `{{APP_NAME}}` and `{{CONTACT_EMAIL}}` come from `src/brand.ts`.
