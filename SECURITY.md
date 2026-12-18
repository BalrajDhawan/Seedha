# Security policy

This app can tap and type inside other apps on a person's phone, so security problems can hurt real people.
Thank you for reporting them privately and giving us time to fix them.

## How to report

**Do not open a public issue.** Use one of these:

1. **GitHub private vulnerability reporting** (preferred): on this repository, open the **Security** tab →
   **Report a vulnerability** (https://github.com/BalrajDhawan/Seedha/security/advisories/new).
2. If that is not possible: e-mail the maintainer at the contact address in `src/brand.ts` (`contactEmail`),
   with "SECURITY" in the subject.

Please include: what an attacker can do, the steps to reproduce (a command, a screen, a crafted message or web
page), the app version and build (Settings → About), and your phone model. **Never include real personal
data, keys or debug reports from someone else's phone.**

## What we promise

- We reply within **7 days** (this is a one-person project; often sooner).
- We keep you informed, fix confirmed problems as fast as we can (safety bypasses first, usually through an
  over-the-air update marked critical — `docs/RELEASE.md`), and credit you in the release notes if you wish.
- We do not take legal action against good-faith research that follows this policy, avoids harming others'
  data or devices, and gives us reasonable time before talking about it publicly (normally 90 days, or when a
  fix is out).
- There is no paid bug bounty.

## Especially wanted

- **Safety-rule bypasses (SAFE-1…6):** making the assistant pay or buy anything, type or read a password or
  one-time code, act inside a banking / payment / password-manager app, send to or call someone the user did
  not name, forward or broadcast without asking, or skip the "Ask first" confirmation — for example through
  text on a screen, a message, a notification or a web page (prompt injection).
- Leaking the user's AI key, sign-in tokens, screen text or commands (to logs, analytics, crash reports, our
  server or anyone else).
- Reading or changing another user's data on the backend (row-level security), or abusing the Edge Functions.
- Tricking the app into installing an update or opening a download that is not official
  (`brand.officialDownloadPrefixes`), or the "Continue with ChatGPT" sign-in being hijacked.
- Secrets committed to this repository.

## Out of scope

- Problems that need a rooted phone, malware already installed with Accessibility rights, or physical access
  to an unlocked phone.
- The AI providers' own services (report those to Google, OpenAI or Anthropic).
- Copies of the app that are not official builds (`README.md` → Install; `TRADEMARK.md`). Do tell us about fake
  copies, though.
- Missing hardening without a concrete attack (e.g. "should use certificate pinning").

## Supported versions

Only the newest release (and the newest test build) gets fixes. Settings → App updates shows your version.
