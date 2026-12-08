# What the user relies on seeing (the real-turn contract)

Each behavior below is replayed from a recorded real turn (`tools/starter/real-turns/fixtures/`, run by
`node tools/starter/real-turns/run.mjs`), or says plainly why it waits for one. The audit fails a behavior with neither,
a named fixture that is missing, and a fixture no behavior names. A fixture's expected output changes only in a commit
that names the behavior change. Fixtures keep only the engine's markers, shell command names and file extensions; every
other word is scrubbed, and a slot marked "synthetic trigger" holds an invented sentence.

Plan: [real-turn suite](../../docs/plans/2026-11-13-real-turn-suite.md).

| Behavior | Fixtures |
|---|---|
| A code file written through the shell (heredoc, inline script) is stopped, with the 🛡️ line saying why | guard-blocks-shell-write |
| An upset or frustrated message is acknowledged (🚨), in each write form of the Issue line, quotes included | waiting: no real acknowledgement is recorded on this machine yet; the first one after the next upgrade |
| A turn the end check held and the agent then fixed shows "caught: <what>" | waiting: the line is new in this release; recorded from its first real turn |
| An unsafe action blocked during the day shows in the next day's 📊 summary | waiting: the summary is new in this release; recorded from its first real showing |
| A clean turn gets no hold and no line | waiting: needs a recorded Stop with no output; recorded from the next real clean turn |
| The work log closes what the turn did, and lists what is still open | waiting: recorded from the next real turn that closes an item |
| A commit and an engine upgrade go through, in the plain and the .anzuelo/engine layouts | waiting: recorded from the next real upgrade turn |
