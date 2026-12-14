# Overseer: start here

This folder coordinates several project sessions. One Claude Code session, the overseer, works here; each project
has its own session in its own folder. The overseer plans, checks and relays; the project sessions do the work.

## The files
| File | What it holds | Who writes it |
|---|---|---|
| `SHARED-FACTS.md` | Facts and the user's decisions every session reads first | Any session, the same turn a decision is made |
| `QUEUE.md` | Working on (in priority order), Next, Waiting on the user, Done recently | The overseer |
| `approvals/` | One file per yes/no question that truly needs the user | The session that asks; it deletes the file once answered |
| `sessions.conf` | One row per session: window, folder, first prompt, extra folders | The user, or `sessions.mjs add` |
| `prompts/` | The first prompt of each kind of session, and the hourly check-in | The user |
| `.sessions/` | Session ids and built prompts (never committed) | `sessions.mjs` |

## Commands
- `node tools/overseer/sessions.mjs start` opens a tmux window per row of sessions.conf.
- `node tools/overseer/sessions.mjs reopen` brings every stopped session back on its own conversation.
- `node tools/overseer/sessions.mjs stop` asks each session to stop after its current step.
- `node tools/overseer/sessions.mjs list`, `add NAME FOLDER [PROMPT]`, `retire NAME`, `checkin`. Add `--dry-run`
  to see what any of them would do; it changes nothing.
- `node tools/overseer/check.mjs` lists what needs tidying (old approvals, undated items); silent when all is fine.

The overseer's runbook is `docs/playbooks/overseer.md`. The newcomer guide is docs/overseer.md in the starter folder.
