#!/usr/bin/env bash
# OSS-1: Developer Certificate of Origin check. Every commit in <base>..<head> (merge commits excluded) must
# carry a "Signed-off-by: Name <email>" line whose email is the commit author's email (git commit -s adds it).
# No commit is exempt by its author email alone (anyone can fake one). Only when CI runs it for the
# maintainer's own pull request does it pass DCO_EXEMPT_EMAILS (comma-separated, from
# .github/dco-exempt-authors on the target branch): commits authored by those addresses are skipped, every
# other commit in that PR is still checked. Dependabot PRs are skipped by the workflow (verified PR author).
# Run it yourself before opening a PR:  npm run check:dco -- origin/main HEAD
set -euo pipefail
base="${1:?usage: check-dco.sh <base-ref> <head-ref>}"
head="${2:-HEAD}"

fail=0
count=0
exempt=0
while IFS= read -r sha; do
  [ -z "$sha" ] && continue
  count=$((count + 1))
  author_email=$(git log -1 --format='%ae' "$sha")
  subject=$(git log -1 --format='%s' "$sha")
  if [ -n "${DCO_EXEMPT_EMAILS:-}" ]; then
    lower=$(printf '%s' "$author_email" | tr '[:upper:]' '[:lower:]')
    case ",$(printf '%s' "$DCO_EXEMPT_EMAILS" | tr '[:upper:]' '[:lower:]')," in
      *",$lower,"*) exempt=$((exempt + 1)); continue ;;
    esac
  fi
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
echo "DCO: $count commit(s) checked, all signed off ($exempt by the maintainer's listed authors skipped)."
