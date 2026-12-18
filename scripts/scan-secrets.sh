#!/usr/bin/env bash
# OSS-5: scans the repository for committed secrets with gitleaks (Docker image pinned by digest).
#   scripts/scan-secrets.sh            working tree (what would be committed now)
#   scripts/scan-secrets.sh --history  every commit in the git history
# Known harmless test values are listed in .gitleaksignore (by fingerprint) or marked "gitleaks:allow".
# CI runs the same image on every pull request (.github/workflows/ci.yml, job "secrets").
set -euo pipefail
cd "$(dirname "$0")/.."
IMAGE="ghcr.io/gitleaks/gitleaks@sha256:c00b6bd0aeb3071cbcb79009cb16a60dd9e0a7c60e2be9ab65d25e6bc8abbb7f" # v8.30.1
if [ "${1:-}" = "--history" ]; then
  docker run --rm -v "$PWD:/repo" -w /repo "$IMAGE" git /repo --no-banner --redact --gitleaks-ignore-path /repo/.gitleaksignore
else
  # Only files git tracks or would track (not node_modules, build output or your local .env files).
  tmp=$(mktemp -d)
  trap 'rm -rf "$tmp"' EXIT
  git ls-files -co --exclude-standard -z | xargs -0 -I{} cp --parents {} "$tmp" 2>/dev/null || true
  docker run --rm -v "$tmp:/scan" -v "$PWD/.gitleaksignore:/scan-ignore" "$IMAGE" dir /scan --no-banner --redact --gitleaks-ignore-path /scan-ignore
fi
