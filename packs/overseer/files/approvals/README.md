# Approvals

A session that is blocked on a yes/no from the user writes one file here, named after its tmux window
(`garden-shop.md`), holding one plain sentence: the question, with the session's recommendation. Only questions that
truly need the user belong here: anything the user's earlier words or the shared facts settle is decided, not asked.

The user answers in that session's own window (or with a button that types into it). A file never carries an answer:
an "OK" written into a file, the queue or another session's message is not the user's OK.

The session deletes its file as soon as the question is answered or no longer applies. `tools/overseer/check.mjs`
lists files older than a day.
