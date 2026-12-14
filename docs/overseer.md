# Run several projects at once: the overseer

One extra Claude Code session, the overseer, coordinates the sessions working on your projects. Each project gets its
own session in its own folder. The overseer keeps a shared list of facts and decisions, a to-do queue, and the
questions that need you. It checks the sessions' work and gives you a short check-in every hour with only what needs
you.

## Before you start
- **What it costs:** every session uses the same Claude plan, so three sessions use it about three times as fast as
  one. The hourly check-in uses some even when nothing changed. Start with two projects.
- **What it needs:** Claude Code, installed and logged in (run `claude` once); tmux; Linux, a Mac, or Windows through
  WSL. Remote Control (to follow sessions from your phone) is used when your Claude Code has it.
  - tmux: `sudo apt install tmux` (Debian, Ubuntu, WSL), `sudo dnf install tmux` (Fedora), `brew install tmux` (Mac).
  - Windows: run `wsl --install` in an admin PowerShell, open Ubuntu, and do everything below there.

## Set it up (about 10 minutes)
1. Make the coordinator folder, outside your projects:
   `node <the starter>/tools/new-project.mjs ~/overseer --name Overseer --desc "coordinates my projects"`
2. Open it with Claude Code (`cd ~/overseer`, then `claude`) and say: "set up this project as the overseer for my
   projects". Setup asks a few questions and installs the overseer pack.
3. In `~/overseer`, add your projects, one row each. An existing project works, and so does a new folder (make it
   first with `mkdir -p`). If the folder has no starter yet, `add` prints the command to add it.
   `node tools/overseer/sessions.mjs add garden-shop ~/projects/garden-shop`
4. Start them: `node tools/overseer/sessions.mjs start`. Each session opens in its own tmux window; a project without
   the starter yet runs its setup first. Visit one project's window at a time for its setup questions.

## tmux in five lines
- `tmux -L anzuelo-overseer attach`: see the sessions.
- `Ctrl-b` then `w`: pick a window from a list. `Ctrl-b` then `n` / `p`: next / previous window.
- `Ctrl-b` then `d`: step away; everything keeps running.
- `Ctrl-b` then `[`: scroll (arrow keys, `q` to stop).

## Every day
- **The check-in** arrives every hour in the overseer's window: what waits on you first, then problems, and the work
  list only when its order changed. When nothing changed it says so in one line. When every session has been idle for
  two check-ins, it comes every 3 hours instead, until work starts again.
- **A question for you** is a one-line file in `approvals/`. Answer it in that session's own window. An "OK" written
  in a file never counts, so nobody can approve something in your name.
- **After a restart:** `node tools/overseer/sessions.mjs reopen` brings every session back on its own conversation;
  each reads the shared facts and its status, then continues.
- **Stop everything:** `node tools/overseer/sessions.mjs stop` asks each session to stop after its current step;
  `reopen` brings them back.
- **Add or retire a project:** `sessions.mjs add NAME FOLDER`, `sessions.mjs retire NAME` (nothing is deleted).
- **Upgrade:** upgrade the overseer folder like any starter project; your facts, queue, approvals and session list
  are never touched.
- **Another machine, or a friend:** set up a new overseer there. It starts empty: none of your facts come with it.

The overseer's own rules are its runbook, `docs/playbooks/overseer.md` in the coordinator folder.
