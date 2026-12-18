# Releasing the app (owner's runbook)

**In plain words:** there are two ways to get a change onto phones. Small changes (screens, wording, the AI
prompt, safety rules written in JavaScript) go **over the air**: the app downloads them quietly and uses them
the next time it is opened — no new install. Changes to the Android part (native code, new native packages,
icons) need a **new APK** that people install. The app itself makes sure an over-the-air update never lands on
an APK it does not fit, never restarts the app in the middle of a task, and can tell people with a too-old APK
to install the new one. This page says which buttons to press for each case.

Technical background: `docs/architecture/release.md`. Decisions: `docs/DECISIONS.md` (M8).

---

## 1. Is my change "over the air" or "new APK"?

| Change | Goes out as | Commit tag |
|---|---|---|
| Anything in `src/` except `src/brand.ts`, prompts, texts, tests | over-the-air update | `[ota]` |
| `modules/seedha-agent/android/**` (Kotlin), the config plugin, `app.config.ts` settings, `src/brand.ts`, a new or upgraded package with native code, icons / splash | new APK | `[native]` |
| Adding or changing an **install / build hook** in `package.json` (`preinstall`, `install`, `postinstall`, `prepare`, `prepublish`, `eas-build-*`) or a file such a hook runs | new APK | `[native]` |
| Any other npm script (`lint`, `test`, …) | neither | `[ota]` |
| `eas.json` build settings beyond `channel`, `environment`, `distribution`, `developmentClient`, `extends`, `env.APP_VARIANT` and `android.buildType` (e.g. `prebuildCommand`, `gradleCommand`, `image`, `node`) | new APK — but the fingerprint does **not** see `eas.json`, so such a field could change the APK without changing the runtime version. `tests/unit/openSource.test.ts` fails if one appears; then decide with Claude how to cover it before merging | `[native]` |
| Supabase migrations / Edge Functions / remote config | neither — the server changes for everyone | `[ota]` |

Not sure? Let the computer decide — it compares the "native fingerprint" (a checksum of everything native):

```
npm run fingerprint:against origin/main   # does THIS branch change anything native?
npm run fingerprint:check                 # does the code differ natively from the last APK that was built?
```

"SAME" = over the air is fine. "DIFFERENT" = needs a new APK (the list shows what changed).

## 2. The numbers

| Name | Where | What it is | When it changes |
|---|---|---|---|
| **Build number** (`NATIVE_BUILD`, Android `versionCode`) | `app.config.ts` | One whole number per installable build. The server's `min_native_version` / `recommended_native_version` compare against it. | **+1 for every APK / AAB you give to anyone.** Never goes down. |
| **Version name** (`APP_VERSION`) | `app.config.ts` | What people see, `0.<milestone>.<fix>` (e.g. `0.8.0`). | When a milestone ships, or a fix release. |
| **Runtime version** | computed (fingerprint) | Ties over-the-air updates to the APKs they fit. | By itself whenever something native changes. |
| **Channel** | `eas.json` | Which updates an APK listens to: `preview` APKs → **beta**, `production` builds → **production**. | Fixed per build profile. |

Build 1 = every APK up to the M5 checkpoint build. Build 2 = the next build, version 0.9.0 (M6 voice + M7 crash reports + M8 updates + M9 About / What we collect).

## 3. Publish an over-the-air update to the beta testers

Prerequisites: changes merged to `main`, all tests green, `native-fingerprint.json` recorded for the APK the
testers have (see section 5), `EXPO_TOKEN` set (or `npx eas-cli login`).

```
git checkout main && git pull
scripts/publish-update.sh beta "What changed, in plain words"
```

The script picks the matching build profile, refuses if the native fingerprint changed (then you need a new
APK, section 5) and runs `eas update` for Android on channel `beta` with the `preview` server settings.
Phones pick it up within about 30 minutes of opening the app (or Settings → App updates → Check for updates)
and use it the next time the app is opened. Settings shows the running update id.

**Do not** copy a beta update to production with `eas update:republish`: beta and production builds have
different settings (debug tools), so different runtime versions — the copy would reach no one.

## 4. Publish to everyone (production)

Same, with the production profile (needs the `EXPO_PUBLIC_SUPABASE_URL` / `_ANON_KEY` variables in the EAS
**production** environment — HUMAN-TODO 21):

```
scripts/publish-update.sh production "What changed"
```

### Critical updates (apply right away)

Use only for urgent fixes (a safety bug, a crash). After publishing, mark it in Supabase → SQL editor:

```sql
update public.remote_config
set value = jsonb_set(value, '{beta}', to_jsonb('2026-12-20T10:00:00Z'::text)), version = version + 1, updated_at = now()
where key = 'critical_updates';   -- use 'production' instead of 'beta' for that channel
```

Put a time **just before** you published (UTC). Every phone whose running code is older than that time
installs the update as soon as it has it, shows "Installing an important update…" for 3 seconds and
restarts — but **never while a task is running** and never while the app is in the background (it waits).
Phones that already have newer code ignore it. You can leave the value there; set it back to `null` when you like.

A critical restart also waits while someone is giving a command (mic listening, "Heard: … [Start]" showing, or **unsent text in the command box**). Unsent text holds it until that person sends or clears it, or the app is closed and reopened (then the update is used anyway at launch) — by design, so typed text is never lost.

### Roll back a bad update

`npx eas-cli update:rollback` (choose the channel; it either republishes the previous update or tells phones to
go back to the code built into the APK). If the bad update is harmful, also set the critical marker (above)
to the time of the roll back, so phones switch at once instead of at the next launch. expo-updates also rolls
back by itself when an update crashes at start-up.

## 5. Make a new APK (native change)

1. In `app.config.ts`: `NATIVE_BUILD` + 1 (and `APP_VERSION` if this is a milestone release). Commit `[native]`.
2. `npm run fingerprint:record` and commit `native-fingerprint.json` (`[native]`) — it is what over-the-air
   updates are checked against from now on.
3. Beta: `npx eas-cli build --platform android --profile preview` (APK, channel beta). Production:
   `--profile production` (AAB for a store) or `--profile production-apk` (APK for direct download).
   Free plan: about 30 builds a month — build at phone checkpoints only.
   **Check before publishing any update to it:** the runtime version on the EAS build page (or in the app:
   Settings → App updates, "runtime …") must start with the same characters as the `hash` for that profile in
   `native-fingerprint.json`. If it differs, something native changed between recording and building: record
   again from the commit that was built, and do not publish updates until they match.
4. Publish the download (section 6) and record it (optional but useful) in the `app_versions` table:
   ```sql
   insert into public.app_versions (version, native_build, channel, download_url, apk_sha256, notes)
   values ('0.9.0', 2, 'beta', 'https://…', '<sha-256 of the APK>', 'Voice, crash reports, updates, open source');
   ```
5. Point the app's "Download" button at it (if not the default releases page). **Only two kinds of link are
   accepted** (built into the app, `brand.officialDownloadPrefixes` in `src/brand.ts`): this repository's GitHub
   releases (`https://github.com/BalrajDhawan/Seedha/releases…`) and this project's Expo build pages
   (`https://expo.dev/accounts/balrajdhawan/projects/phone-agent/builds/…`). Plain https, no spaces, no `%`
   codes. Anything else is ignored and the button shows the GitHub releases page. Another place (e.g. your own
   website) needs a code change and an app update.
   ```sql
   update public.remote_config set value = to_jsonb('https://…'::text), version = version + 1, updated_at = now()
   where key = 'update_download_url';
   ```
6. Ask people to update — see section 7.

## 6. Publishing the download (signing — your decision)

- The signing key **never** goes into GitHub (`.gitignore` blocks keystores). EAS keeps it (`npx eas-cli
  credentials`) or you keep it yourself; either way only you can sign releases.
- With every release, publish the APK's **SHA-256** and the **signing certificate fingerprint** next to the
  download, so people can check they have the real app:
  ```
  sha256sum app.apk
  $ANDROID_HOME/build-tools/<version>/apksigner verify --print-certs app.apk   # "Signer #1 certificate SHA-256 digest"
  ```
- **Official builds only from tagged releases (OSS-4):** tag the commit (`git tag v0.9.0 && git push origin
  v0.9.0`; the `v*` tag rule in `docs/GITHUB-SECURITY.md` lets only you do that), then on GitHub run
  Actions → **release-verify** with the tag: it runs the tests on the tag, checks that `APP_VERSION` matches the
  tag and that the tag's native fingerprint equals `native-fingerprint.json` (`fingerprint:check --strict`). It
  never builds or signs anything and holds no keys. Then build the APK **from that tag** with EAS (or on your
  laptop) and upload it to the GitHub release yourself.
- The app's **About** screen (Settings → About) shows the official certificate fingerprint from
  `src/brand.ts` → `officialSigningCertSha256` — fill it in once, when the release key is decided (HUMAN-TODO
  22; a `[native]` change) — next to the certificate the installed copy is really signed with, and says
  "Match" or "Different". Install only from the official links (GitHub releases once the repository is public —
  `brand.releasesUrl`; Expo build pages for the private beta — `brand.officialDownloadPrefixes`).

## 7. Telling old APKs to update (remote config)

| Setting | Effect on phones with a lower build number | Use when |
|---|---|---|
| `recommended_native_version` | A banner on the home screen: "A newer version is available" [Download] [Not now]. "Not now" hides it until you recommend a newer build. | A new APK is out and worth having. |
| `min_native_version` | A blocking "Update needed" screen. No tasks. Still possible: download, privacy policy, terms, export my data, delete my account. | The old APK is unsafe (a native safety bug), or no longer works with the server, or can no longer get important over-the-air fixes. |

```sql
update public.remote_config set value = '2', version = version + 1, updated_at = now() where key = 'recommended_native_version';
update public.remote_config set value = '2', version = version + 1, updated_at = now() where key = 'min_native_version';
```

Rules: raise `min_native_version` **only after** the new APK can be downloaded, never above the newest
build number, and recommend first when you can. Phones see changes within about 15 minutes (or at the next
launch). Safety nets in the app: values that make no sense (negative, above 100,000) and unsafe links are
ignored, and so is a download link outside the two official places (section 5); with no internet the last saved values (or the built-in 1 / 1) are used, which never lock anyone out;
development builds and builds without a build number are never blocked.

## 8. Quick checklist

- [ ] Over the air: `npm run fingerprint:check` says SAME → `scripts/publish-update.sh beta "…"` → test on a phone → `scripts/publish-update.sh production "…"`.
- [ ] Urgent: also set `critical_updates.<channel>`.
- [ ] New APK: `NATIVE_BUILD` + 1 → `npm run fingerprint:record` → commit → tag `v…` → release-verify → `eas build` from the tag → publish SHA-256 + certificate fingerprint → `app_versions` row → `update_download_url` → `recommended_native_version` → later, if needed, `min_native_version`.
