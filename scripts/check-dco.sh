#!/usr/bin/env bash
# OSS-1: Developer Certificate of Origin check. Every commit in <base>..<head> (merge commits excluded) must
# carry a "Signed-off-by: Name <email>" line whose email is the commit author's email (git commit -s adds it).
# Bot commits (Dependabot, GitHub Actions) are exempt. Used by .github/workflows/ci.yml on pull requests;
# run it yourself before opening a PR:  npm run check:dco -- origin/main HEAD
set -euo pipefail
base="${1:?usage: check-dco.sh <base-ref> <head-ref>}"
head="${2:-HEAD}"

fail=0
count=0
while IFS= read -r sha; do
  [ -z "$sha" ] && continue
  count=$((count + 1))
  author_email=$(git log -1 --format='%ae' "$sha")
  subject=$(git log -1 --format='%s' "$sha")
  case "$author_email" in
    *'[bot]@users.noreply.github.com') continue ;;
  esac
  # Trailers only (git interpret-trailers), so a quoted "Signed-off-by" in the message body does not count.
  signoffs=$(git log -1 --format='%(trailers:key=Signed-off-by,valueonly)' "$sha")
  if ! printf '%s\n' "$signoffs" | grep -qiF "<$author_email>"; then
    echo "::error::Commit ${sha:0:12} (\"$subject\") has no 'Signed-off-by: ... <$author_email>' line."
    fail=1
  fi
done < <(git rev-list --no-merges "$base..$head")

if [ "$fail" -ne 0 ]; then
  cat <<'MSG'

Some commits are not signed off. Signing off means you agree to the Developer Certificate of Origin
(https://developercertificate.org/): you wrote the change or have the right to submit it under the
project's licence. Fix it with:
  git rebase --signoff origin/main   # adds the line to every commit of your branch
  git push --force-with-lease
See CONTRIBUTING.md.
MSG
  exit 1
fi
echo "DCO: all $count commit(s) signed off (bots exempt)."
