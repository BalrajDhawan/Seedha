#!/usr/bin/env bash
# UPD-1: publish an over-the-air update to one channel (owner step — see docs/RELEASE.md).
#
#   scripts/publish-update.sh beta "Fix: clearer error when the AI key is wrong"
#   scripts/publish-update.sh production "Same fix for everyone"
#
# What it does, in order:
#  1. Picks the matching build profile: beta = the "preview" APKs, production = the "production" builds. The
#     profile changes the app config (debug tools on/off), which is part of the runtime fingerprint (UPD-3),
#     so an update made with the wrong profile would not reach any phone.
#  2. Stops if the native fingerprint differs from the last native build (native-fingerprint.json): such an
#     update could not reach the installed APKs — build a new APK instead.
#  3. Runs `eas update` for Android with that channel and the matching EAS environment (so the bundle gets
#     the right EXPO_PUBLIC_* server address).
# Needs EXPO_TOKEN (or `eas login`). Never run from CI or by an agent without the owner's go-ahead: it
# reaches real phones.
set -euo pipefail
cd "$(dirname "$0")/.."

channel="${1:-}"
message="${2:-}"
case "$channel" in
  beta) profile=preview ;;
  production) profile=production ;;
  *) echo "usage: $0 <beta|production> \"<message>\"" >&2; exit 2 ;;
esac
if [ -z "$message" ]; then echo "a message is required (what changed, in plain words)" >&2; exit 2; fi
if [ -n "$(git status --porcelain)" ]; then echo "commit or stash your changes first (the update must match a commit)" >&2; exit 2; fi
if [ ! -f native-fingerprint.json ]; then
  echo "native-fingerprint.json is missing: record it when the native build is made (npm run fingerprint:record)" >&2
  exit 2
fi

node scripts/fingerprint.mjs check --strict

env -u EAS_BUILD_PROFILE APP_VARIANT="$profile" npx eas-cli update \
  --channel "$channel" \
  --environment "$profile" \
  --platform android \
  --message "$message" \
  --non-interactive
