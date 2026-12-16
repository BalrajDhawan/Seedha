# Decisions (append-only)

Format: date · decision · why · alternatives considered. Never edit old entries — add a new one that supersedes.

## 2026-12-16 · Working branch for this cloud session
- **Decision:** M0 work is pushed to `claude/compassionate-cori-r3wwlb` instead of `m0-foundations`.
- **Why:** the cloud session is only allowed to push to its assigned branch.
- **Alternatives:** `m0-foundations` (CLAUDE.md default) — use once the owner permits.

## 2026-12-16 · AGT-9 loop location
- **Decision:** pending — decided by the M0 phone spike.
- **Default preference (CLAUDE.md):** loop in JS kept alive by the native foreground service; fall back to native Kotlin if JS doesn't survive 3 minutes in background.
