#!/bin/bash
# Push a release that passed both chains (two-chains.sh): commit its proof in the frozen copy, bring it into main, push,
# then merge main into the working branch. Stops at the first failed step and pushes nothing then. Lesson (2026-11-14):
# a pipe hid a refused fast-forward and the push went on. When main moved since the copy was made, the release comes
# in as a merge, allowed only when main's own extra commits touch nothing outside docs/plans/.
# Usage: bash tools/starter/release/push-release.sh <commit> "<proof commit message>" [main checkout] [working checkout] [remote]
# Starter-only; its test: tools/starter/release/push-release-check.sh (run by the v2 self-test; not named *.test.*, which
# an installed app's test runner would collect from the engine folder).
set -euo pipefail
# (the whole body in braces, parsed before it runs: an edit during a run cannot change it. Lesson (2026-11-15))
{
HERE=$(cd "$(dirname "$0")" && pwd)
SHA="$1"; MSG="$2"
MAIN="${3:-$(cd "$(git -C "$HERE" rev-parse --path-format=absolute --git-common-dir)/.." && pwd)}"; WORK="${4:-$(cd "$HERE/../../.." && pwd)}"; REMOTE="${5:-origin}"
SHA=$(git -C "$MAIN" rev-parse -q --short --verify "$SHA^{commit}" 2>/dev/null || echo "$SHA") # (as frozen-chain.sh names its copy: git's short id, which may be longer than the one typed; an id main doesn't know stays as given)
F="$HOME/.anzuelo-frozen/rel-$SHA"
[ -d "$F" ] || { echo "no frozen copy $F"; exit 1; }
cd "$F"
# (the proof must name the commit the chain tested, with its time limits judged: a missing, restored or stale proof is
# never pushed. The tested commit is the copy's HEAD, or its parent when an earlier run of this script already committed
# the proof and stopped later. Lesson (2026-12-17): a frozen copy's proof was restored by hand, and this script would have
# pushed the release with the previous release's proof)
TESTED=$(git rev-parse HEAD)
if [ -z "$(git status --porcelain -- tools/hooks/engine-proof.json)" ] && git rev-parse -q --verify HEAD~1 > /dev/null && [ -z "$(git diff --name-only HEAD~1 HEAD | grep -v -e '^tools/hooks/engine-proof.json$' -e '^tools/starter/reviews/v2-untested.txt$' || true)" ]; then TESTED=$(git rev-parse HEAD~1); fi
PROOF=$(node -e 'try { const j = JSON.parse(require("fs").readFileSync("tools/hooks/engine-proof.json", "utf8")); process.stdout.write(`${j.commit || ""} ${j.speed && j.speed.stop && j.speed.v2 ? "judged" : "not-judged"}`); } catch { process.stdout.write("unreadable"); }')
[ "$PROOF" = "$TESTED judged" ] || { echo "the frozen copy's proof does not name the tested commit $TESTED with its time limits judged ($PROOF): stopped, nothing pushed; run the pair again"; exit 1; }
if [ -n "$(git status --porcelain -- tools/hooks/engine-proof.json)" ]; then
  git add tools/hooks/engine-proof.json tools/starter/reviews/v2-untested.txt
  git commit -q -m "$MSG"
fi
if git log -1 --format=%B | grep -qiE 'co-authored|generated with|claude'; then echo "AI credit in the proof commit: stopped"; exit 1; fi
B=$(git rev-parse --abbrev-ref HEAD)
cd "$MAIN"
git fetch -q "$F" "$B"
# (the release's own tree holds nothing the publish check refuses, read before anything reaches main, so a refusal
# leaves main as it was: this script's own checker (always the newest matcher) in a throwaway worktree of the release,
# which finds the main folder's private lists; never printed here, its places are in node tools/hooks/publish.mjs.
# Lesson (2026-12-17): a private path reached a public file because the checker of the day missed its spelling)
G=$(mktemp -d)/tree; trap 'git -C "$MAIN" worktree remove --force "$G" > /dev/null 2>&1 || true; git -C "$MAIN" worktree prune > /dev/null 2>&1 || true; rm -rf "$(dirname "$G")"' EXIT
git worktree add -q --detach "$G" FETCH_HEAD
# (a flag stops it too: a "check this" line nobody reads before a public push is how a private path got out; a false
# flag is waived in the private lists, never by a switch here. Oversight, 2026-12-17)
(cd "$G" && node "$HERE/../../hooks/publish.mjs" --flags-too > /dev/null 2>&1) || { echo "the publish check refuses or flags the release's tree (node tools/hooks/publish.mjs on it names the places): stopped, nothing pushed, main unchanged"; exit 1; }
git worktree remove --force "$G"; trap - EXIT; rmdir "$(dirname "$G")" 2> /dev/null || true
if ! git merge --ff-only -q FETCH_HEAD; then
  other=$(git diff --name-only FETCH_HEAD...HEAD)
  if [ -n "$(printf '%s\n' "$other" | grep -v '^docs/plans/' | grep -v '^$' || true)" ]; then echo "main has changes outside docs/plans/ the release lacks: stopped, nothing pushed"; printf '%s\n' "$other"; exit 1; fi
  git merge --no-ff --no-edit -q -m "Merge release $SHA (proof committed in the frozen copy)" FETCH_HEAD
fi
# (and the tree pushed is the one on disk: main's tracked files match its commit)
[ -z "$(git status --porcelain --untracked-files=no)" ] || { echo "main has uncommitted changes, so the tree on disk is not the one being pushed: stopped, nothing pushed"; exit 1; }
git push "$REMOTE" main
git log --oneline -1
if [ "$WORK" != "$MAIN" ]; then cd "$WORK"; git merge --no-edit -q main; git log --oneline -1; fi
}
