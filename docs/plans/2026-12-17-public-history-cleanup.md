---
status: proposed
---
# Plan: private items in the public repo's history

**For the owner to decide.** Nothing here has been run. Counts, paths and commit ids only: no term and no hit is
quoted anywhere.

## What is there (recounted 2026-12-17 with the current private-terms list)
- **Published history (origin/main, 1565 commits):** 15 commits add 20 lines that the private-terms list refuses, 18
  in files and 2 in commit messages, from 2026-10-25 to 2026-11-24. The commits are 7499921e7, a5a0786e6, 5557f707d,
  68c9e6ccd, 549284624, e6e2dc434, 673012c4e, cc3fbbe8d, 2f340f547, 0189a6c2d, 83ebe8851, 754e70e33, 8ea548f02,
  233803b2f and 16bbbc01a. (The earlier count of 13 commits and 19 lines used an older list and left out commit
  messages.)
- **Paths:** README.md, docs/plans/2026-11-11-temp-hygiene.md, docs/plans/2026-11-12-user-facing-text-audit.md,
  tools/hooks/hooks-main.mjs, tools/hooks/hooks.mjs, tools/hooks/selfcheck.mjs, tools/hooks/v2/selftest.mjs,
  tools/starter/RESUME-2026-11-17.md, tools/starter/STARTER-CHANGELOG.md, tools/starter/STATUS.md, plus 2 commit
  messages. LICENSE is left out on purpose: it names the copyright holder, which the publish check allows.
- **Current public tree (origin/main at edacbdeeb):** 5 files besides LICENSE still hold 7 such lines. The release
  candidate (53dd21c2e, and 76ab449b9 after it) removes them all, so none of the options below is complete until that
  release is pushed.
- **On GitHub, read on 2026-12-17:** the repo is public. It has 0 forks, 0 stars, 0 pull requests (open or closed),
  0 releases and 0 tags, and one branch (main). Traffic for the last 14 days: 112 clones from 28 unique cloners and 1
  page view. How many of those clones are the owner's own machines and sessions is not known.
- **Local copies that build on the old ids:** the worktree branch app-port (94 commits past origin/main at
  76ab449b9), the main checkout, 2 local backup tags, and the frozen release copies under ~/.anzuelo-frozen.

## What GitHub keeps after a rewrite
Source: GitHub's page "Removing sensitive data from a repository", read 2026-12-17.
- Old commits stay reachable to anyone who knows their commit id, in cached views and through pull requests that
  reference them. GitHub Support can remove cached views and dereference old commits. They ask for the owner and repo
  name, the first changed commit(s), and the type of data (never the data itself).
- Forks and other people's clones cannot be cleaned: "You cannot remove sensitive data from other users' clones."
  There are 0 forks today. Unknown cloners may hold a copy.
- The page recommends git-filter-repo (2.47 or later, with `--sensitive-data-removal`). All commit ids change, and
  commit and tag signatures are dropped. Anyone pushing from an old clone brings the old commits back. Collaborators
  must rebase, not merge, or clone again.

## Options
### (a) Leave the history; push the clean tree
- **Changes for cloners and forks:** nothing. The 20 lines stay readable in history for anyone who looks.
- **Tags and releases:** none affected.
- **GitHub copies:** everything stays, since nothing is removed.
- **Steps and backup:** push the release that cleans the tree (already waiting on the owner's OK). There is nothing
  to back up.
- **Cost:** none. **Gain:** none for the history.

### (b) Rewrite the 15 commits with git-filter-repo, then force-push main
- **Changes for cloners and forks:** all 1,565 commit ids change (the first hit is the root commit). Old clones
  no longer match: their owners must clone again or rebase. A push from an old clone brings the lines back.
- **Tags and releases:** none on GitHub. The 2 local backup tags point at old ids and are left as they are, or
  rewritten with the rest.
- **GitHub copies:** old commits stay reachable by id and in cached views until GitHub Support dereferences them. A
  support request is needed (owner, repo, first changed commit, data type). Forks: 0 today.
- **Steps:**
  1. Back up first: a mirror clone of the public repo kept outside every project, plus a bundle of all local branches
     (app-port included).
  2. Push the clean release first, so the rewrite starts from a clean tree.
  3. In a fresh mirror clone, run filter-repo with a replace-text file built from the private list. That file stays
     outside every repo and is deleted after. Also replace the 2 commit messages. LICENSE is excluded.
  4. Check the result: the history count above gives 0, the tree is byte-identical to the release, and the release
     chains pass on the new head.
  5. Turn off branch protection if it is on, force-push main, then turn it back on.
  6. Send GitHub Support the cached-view request.
  7. Rebase app-port and the main checkout onto the new main. The frozen copies and logs that name old ids stay as
     records.
- **Needs:** git-filter-repo installed, which is new software (rule 6 and the install rule), and the owner's OK for
  the force-push.
- **Cost:** about half a day of careful work. Every old id in the docs, plans and logs then points nowhere.

### (c) A fresh repo with squashed history
- **Changes for cloners and forks:** the old repo is deleted, or emptied and archived, and a new one starts from one
  commit of the clean tree. Old clones can't pull at all, and every clone must start over.
- **Tags and releases:** none exist on GitHub, so none are lost. The history is lost publicly, though it can be kept
  privately in a local bundle.
- **GitHub copies:** deleting the old repo takes its commits off GitHub's pages. Cached views can still need the
  support request. Unknown clones keep the old history.
- **Steps:**
  1. Back up the whole repo as a private bundle and mirror.
  2. Build one squashed commit of the clean release.
  3. Make the new repo public: a new GitHub repo, which needs the owner's OK.
  4. Point origin at it and delete or archive the old repo (the owner's OK).
  5. Send the support request if the old repo is kept archived.
- **Cost:** the public loses the history. Every old id in docs and logs points nowhere. The repo's address changes
  unless the old one is deleted first and its name reused.

## Recommendation
**(b), but only if the owner wants the 20 lines gone from history. Otherwise (a).**
- The case for (b): the repo has no forks, pull requests, releases or tags, so a rewrite now is about as cheap as it
  will ever get, and it gets cheaper by nothing with time. It keeps the history and the address, and it removes the
  lines from every normal view. The support request covers the cached views.
- (c) loses more (the history and possibly the address) and gains nothing over (b) here.
- Either way, nothing can clean the 28 unique clones from the last 14 days. If any of the 20 lines is a secret
  rather than a name, rotate it first, whichever option is picked.

## Done when (if (b) is chosen)
- [ ] Backups exist, and one has been checked by restoring it into a scratch folder.
- [ ] The clean release is pushed.
- [ ] The rewritten history gives 0 lines by the recount, and its tree matches the release byte for byte.
- [ ] Both release chains pass on the rewritten head.
- [ ] Force-push done with the owner's OK. A fresh clone gives 0 by the recount.
- [ ] The GitHub Support request is sent, with no data in it.
- [ ] app-port and the main checkout are rebased onto the new main, and their suites pass.
