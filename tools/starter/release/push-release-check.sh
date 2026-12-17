#!/bin/bash
# push-release.sh on throwaway repos: a refused merge pushes nothing and exits non-zero; a plans-only divergence merges
# and pushes; a fast-forward pushes. Prints PASS/FAIL per case.
S="$(cd "$(dirname "$0")" && pwd)"; T=$(mktemp -d); export HOME="$T/home"; mkdir -p "$HOME/.anzuelo-frozen"
export GIT_AUTHOR_NAME=t GIT_AUTHOR_EMAIL=t@example.com GIT_COMMITTER_NAME=t GIT_COMMITTER_EMAIL=t@example.com
g() { git -c user.name=t -c user.email=t@example.com "$@"; }
setup() { rm -rf "$T/remote.git" "$T/main" "$T/work" "$HOME/.anzuelo-frozen/rel-$1"
  git init -q --bare "$T/remote.git"; g clone -q "$T/remote.git" "$T/main" 2>/dev/null; cd "$T/main"; mkdir -p tools/hooks tools/starter/reviews docs/plans
  echo '{}' > tools/hooks/engine-proof.json; echo x > tools/starter/reviews/v2-untested.txt; echo a > code.mjs
  g add -A; g commit -qm start; git push -q origin HEAD:main 2>/dev/null; git branch -q -M main
  g clone -q "$T/main" "$T/work" 2>/dev/null; g clone -q "$T/main" "$HOME/.anzuelo-frozen/rel-$1" 2>/dev/null
  cd "$HOME/.anzuelo-frozen/rel-$1"; echo b > code.mjs; g commit -qam "engine change"; echo "{\"commit\":\"$(git rev-parse HEAD)\",\"speed\":{\"stop\":true,\"v2\":true}}" > tools/hooks/engine-proof.json; }
head_of() { git --git-dir="$T/remote.git" rev-parse main; }
run() { bash "$S/push-release.sh" "$1" "Proof: test" "$T/main" "$T/work" origin > "$T/out.txt" 2>&1; echo $?; }
# 1. main has a code change the release lacks: stop, nothing pushed
setup r1; cd "$T/main"; echo c > other.mjs; g add -A; g commit -qm "code on main"; before=$(head_of); rc=$(run r1)
# (stopped by its own check, not by any error: a syntax error also exits non-zero and once passed this case)
[ "$rc" = 1 ] && grep -q "stopped, nothing pushed" "$T/out.txt" && [ "$(head_of)" = "$before" ] && echo "PASS refused merge: exit $rc, nothing pushed" || { echo "FAIL refused merge: exit $rc"; cat "$T/out.txt"; }
# 2. main has only a plan change: merged and pushed
setup r2; cd "$T/main"; echo p > docs/plans/p.md; g add -A; g commit -qm "plan"; rc=$(run r2)
[ "$rc" = 0 ] && git --git-dir="$T/remote.git" show main:code.mjs | grep -q b && git --git-dir="$T/remote.git" show main:docs/plans/p.md >/dev/null 2>&1 && echo "PASS plans-only divergence merged and pushed" || { echo "FAIL plans-only: exit $rc"; cat "$T/out.txt"; }
# 3. fast-forward: pushed
setup r3; rc=$(run r3)
[ "$rc" = 0 ] && git --git-dir="$T/remote.git" show main:code.mjs | grep -q b && echo "PASS fast-forward pushed" || { echo "FAIL fast-forward: exit $rc"; cat "$T/out.txt"; }
# 6. a proof that does not name the tested commit with its time limits judged is never pushed: restored to the committed
# one, naming another commit, or not judged. Lesson (2026-12-17): a frozen copy's proof was restored by hand
for k in restored other unjudged; do setup "r6$k"; cd "$HOME/.anzuelo-frozen/rel-r6$k"
  case $k in restored) git checkout -q -- tools/hooks/engine-proof.json;; other) echo '{"commit":"0000000000000000000000000000000000000000","speed":{"stop":true,"v2":true}}' > tools/hooks/engine-proof.json;;
    unjudged) echo "{\"commit\":\"$(git rev-parse HEAD)\",\"speed\":{\"stop\":true,\"v2\":false}}" > tools/hooks/engine-proof.json;; esac
  before=$(head_of); rc=$(run "r6$k")
  [ "$rc" = 1 ] && grep -q "proof does not name the tested commit" "$T/out.txt" && [ "$(head_of)" = "$before" ] && echo "PASS a $k proof is refused, nothing pushed" || { echo "FAIL a $k proof: exit $rc"; cat "$T/out.txt"; }; done
# 7. a run that committed the proof and stopped later can run again: the proof names the commit before its own
setup r7; cd "$HOME/.anzuelo-frozen/rel-r7"; g add -A; g commit -qm "Proof: earlier run"; rc=$(run r7)
[ "$rc" = 0 ] && git --git-dir="$T/remote.git" show main:code.mjs | grep -q b && echo "PASS a proof committed by an earlier run is pushed" || { echo "FAIL proof committed earlier: exit $rc"; cat "$T/out.txt"; }
# 8. the tree being pushed holds a private term (an invented path, in a project folder's spelling): stopped, nothing
# pushed, and the term is never printed. Lesson (2026-12-17): a private path reached a public file
setup r8; printf 'V:\\Vossberine\n' > "$T/main/.private-terms"; cd "$HOME/.anzuelo-frozen/rel-r8"; echo 'see `V--Vossberine-notes` here' > notes.md; g add notes.md; g commit -qm "a note"
echo "{\"commit\":\"$(git rev-parse HEAD)\",\"speed\":{\"stop\":true,\"v2\":true}}" > tools/hooks/engine-proof.json; before=$(head_of); mbefore=$(git -C "$T/main" rev-parse main); rc=$(run r8)
wt=$(git -C "$T/main" worktree list | wc -l)
[ "$rc" = 1 ] && grep -q "publish check refuses or flags the release's tree" "$T/out.txt" && ! grep -qi "vossberine" "$T/out.txt" && [ "$(head_of)" = "$before" ] && [ "$(git -C "$T/main" rev-parse main)" = "$mbefore" ] && [ "$wt" = 1 ] && echo "PASS a private term in the release stops the push before the merge: main unchanged, nothing pushed, unprinted, no worktree left" || { echo "FAIL private term: exit $rc, main moved or worktree left ($wt)"; sed 's/[Vv]ossberine/<term>/g' "$T/out.txt"; }
# 11. a flag (a "check this" line, here a private name with a hyphen inside) stops the push too, before the merge
# (oversight, 2026-12-17: a flag nobody reads before a public push is how a private path got out)
setup r11; printf 'Vossberine\n' > "$T/main/.private-terms"; cd "$HOME/.anzuelo-frozen/rel-r11"; echo 'the Voss-berine notes' > notes.md; g add notes.md; g commit -qm "a note"
echo "{\"commit\":\"$(git rev-parse HEAD)\",\"speed\":{\"stop\":true,\"v2\":true}}" > tools/hooks/engine-proof.json; before=$(head_of); mbefore=$(git -C "$T/main" rev-parse main); rc=$(run r11)
[ "$rc" = 1 ] && grep -q "publish check refuses or flags the release's tree" "$T/out.txt" && ! grep -qi "berine" "$T/out.txt" && [ "$(head_of)" = "$before" ] && [ "$(git -C "$T/main" rev-parse main)" = "$mbefore" ] && echo "PASS a flagged private name in the release stops the push too: main unchanged, nothing pushed, unprinted" || { echo "FAIL flagged name pushed: exit $rc"; sed 's/[Vv]oss-\?[Bb]erine/<term>/g' "$T/out.txt"; }
cd /; rm -rf "$T"
# 5. the chain runs its scripts as committed in the commit under test: an edit to frozen-chain.sh in the working checkout
# after that commit does not reach the run
R5=$(mktemp -d); mkdir -p "$R5/tools/starter/release"; cp "$S/two-chains.sh" "$S/frozen-chain.sh" "$R5/tools/starter/release/"
( cd "$R5" && git init -q && git add -A && git -c user.name=t -c user.email=t@example.com commit -qm release ) >/dev/null 2>&1
c5=$(git -C "$R5" rev-parse --short HEAD); echo "# EDITED AFTER START" >> "$R5/tools/starter/release/frozen-chain.sh"
# (a clean start, whatever this test inherits, and the copied run's steps see no ANZUELO_RELEASE_REPO/WORK: inherited,
# they skip the copy in any release script a step starts. Lesson (2026-11-15): this case ran inside a chain's
# self-test, inherited the chain's flag, and failed only there)
ran=$(env -u ANZUELO_RELEASE_REPO -u ANZUELO_RELEASE_WORK HOME="$R5/home" ANZUELO_RELEASE_DRY=1 bash "$R5/tools/starter/release/two-chains.sh" "$c5" 2>&1)
# (the control: with the copy step skipped, the same dry run does see the edit, so the case can tell the two apart)
ctl=$(HOME="$R5/home" ANZUELO_RELEASE_DRY=1 ANZUELO_RELEASE_REPO="$R5" ANZUELO_RELEASE_WORK="$R5" bash "$R5/tools/starter/release/two-chains.sh" "$c5" 2>&1)
if printf '%s' "$ran" | grep -q 'Frozen release chain' && ! printf '%s' "$ran" | grep -q 'EDITED AFTER START' && printf '%s' "$ran" | grep -qx 'steps see: 0' && printf '%s' "$ctl" | grep -q 'EDITED AFTER START'; then echo "PASS a working-checkout edit does not reach the running chain, and its steps inherit no release flag"; else echo "FAIL the chain ran the edited working copy, or its steps inherit the release flag: $(printf '%s' "$ran" | tail -2 | tr '\n' ' ')"; fi
rm -rf "$R5"
# 4. each release script's body sits in braces, parsed before it runs, so an edit during a run cannot change it
bad=""; for f in push-release.sh two-chains.sh frozen-chain.sh; do grep -qx '{' "$S/$f" && [ "$(grep -v '^$' "$S/$f" | tail -1)" = "}" ] || bad="$bad $f"; done
[ -z "$bad" ] && echo "PASS release scripts parse whole before running" || echo "FAIL release scripts not wrapped in braces:$bad"
