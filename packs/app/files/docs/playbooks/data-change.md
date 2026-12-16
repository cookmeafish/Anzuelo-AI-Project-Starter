---
name: data-change
summary: Change how the app stores data (schema, format, location, migration) without ever losing the user's data - backup, migration, restore test
triggers: migrate, migration, schema, data format, database change, move the data, rename the data, change where data is saved, convert the data, upgrade the data, data storage, storage format
trigger_regex: \b(add|new|rename|drop|remove) (a |an |the )?(['"]?\w+['"]? )?(column|field|table)\b|\bstore (the )?([\w']+ ){1,3}(too|as well)\b|\b(how|where) (\w+ ){0,2}(is|are) (saved|stored)\b|\bnew format\b
menu: A6
---
# Playbook: change stored data safely

**Use when:** the shape, format or location of stored data changes, including adding a column or field (a nullable
one, or one with a default, still needs steps 1, 2 and 6). Dropping or renaming a column or table, changing a type,
`NOT NULL` without a default, or raising a saved format's version changes data users already have: every step, and
"Data users already have" below. The data-safety rules are in `docs/checks/app-standards.md`.

## Steps
1. **Inventory:** every file, table and key affected, and every reader and writer of it.
2. **Backup first:** the migration creates a uniquely named backup (`backups/<name>-YYYYMMDD-HHMMSS-<random>/`, or
   the folder `docs/foundation.md` names) before touching anything, and refuses to run if the backup fails.
3. **Migrate without deleting:** old data is kept until the new data is verified. Collisions go to a dated backup
   folder. A store that cannot be read, or reads only in part, stops the migration, and it never writes "empty" (one
   bad record in a readable store is set aside instead: "Data users already have").
   Each change is a numbered migration script in the repo, applied only by the migration tool. Run schema changes in
   a transaction where the database allows it (PostgreSQL does; MySQL and Oracle commit DDL at once), set a lock
   timeout, and build large indexes without blocking writes (PostgreSQL `CREATE INDEX CONCURRENTLY`).
   **A live app with old and new versions running at once:** expand (add the new field and write both), backfill old
   records, switch reads once both match, stop writing the old field, then remove it, each as its own release.
   A reversible migration's down step drops what its up step added. Writing one is normal; running it after release
   deletes what users stored there since, so it runs on users' data only after the backup, like any other change.
4. **Test on copies:** real-shaped sample data, including empty, corrupt and huge cases (10x the largest real size, or
   100k records if unknown). Test the **restore** too.
5. **Sandbox folders only,** never the user's real data during development. The answer names the sandbox path used.
6. **Verify** the triple check, plus a before/after count of the records.

## Data users already have
For data the app keeps on the user's device (files, browser storage, a local SQLite database, settings), a format
change ships a conversion that runs by itself when the new version opens older data; the user never converts by hand.
A server database is changed by the migration tool (step 3), never by the app as it starts.
- **One runner, never on real data in development:** a lock lets one copy of the app convert; another window waits.
  A lock file holds the host, process id and start time, and the holder refreshes the time while it works; another
  copy takes it over only when that process is gone on the same host (its id and start time no longer match a
  running process), so a crash never blocks every later start and a slow conversion is never joined by a second. IndexedDB: handle `blocked`, and have open tabs close their
  connection on `versionchange`. While building, it runs only on copies (step 5).
- **Version marker kept with the data:** inside the file, in the same transaction (SQLite `PRAGMA user_version`), or
  IndexedDB's version, so data and marker change together. Every path that writes the new format (saving, import,
  export, settings) writes the marker too, and the conversion checks each record's old shape before changing it, so
  data already new is never converted twice. No marker means the oldest format. A marker newer than the
  app knows: open read-only, never write, and tell the user to update (an older install or another device must not
  save over newer data); for IndexedDB, open without a version number to read it.
- **Backup first, checked:** check free space (about 3 times the data), copy to a uniquely named backup outside the
  folders the app or an update clears, and read it back (size or hash). Browser storage: IndexedDB backs up to a file
  the user downloads or a second database, before the upgrade (open at the current version, copy, close, then open
  with the new version); localStorage backs up to IndexedDB or a download, never to localStorage (one shared ~5 MB
  limit). If the backup fails, convert nothing, keep using the old data, and say so. Keep the newest backup from before
  a format change until the next format change and for at least 30 days, since a bad conversion may show only later;
  remove older ones: each is a copy of private data.
- **Crash-safe:** files: write a temporary file in the same folder, flush it to disk, then replace the old one
  (Python `os.replace`, Node `fs.rename`; both retried when Windows reports the file busy). Local SQLite: one
  transaction; a table rebuild sets `PRAGMA foreign_keys=OFF` before `BEGIN` (inside a transaction it is ignored, and
  most migration runners open one, so turn the runner's off for that step), runs `PRAGMA foreign_key_check` before
  the commit, and sets `PRAGMA foreign_keys=ON` after it; with keys on, dropping the old table deletes every child
  row through its cascades. IndexedDB: only IndexedDB requests inside `onupgradeneeded`, which
  commits by itself once none are pending. localStorage: write the new data under new key names (`lists.v2`), flip one
  marker key last, and remove the old keys only after; readers go by that key. Both copies count against the same
  limit: catch the quota error, leave the old keys, and tell the user rather than failing quietly on every start. A crash at any point leaves either the
  old data whole or the new data whole, and running again is safe.
- **What it cannot convert is set aside, not lost:** a store it cannot read stops the conversion and changes nothing,
  and the app then opens nothing writable over it (a normal load must not treat it as empty and save defaults on
  top). A single bad record goes to a named side file the message points to, the rest is converted, and a later
  version retries it. The user is told what was set aside, where, where the backup is, and how to restore it.
- **Tested on copies of old data:** old-format samples with an empty and a broken case convert and read back in the
  new version, with converted plus set aside equal to the count before; a crash halfway leaves the old data whole; a
  second run changes nothing; the restored backup opens and its counts match.
- **The answer** reports it on two lines, `Conversion test: <what ran, counts>` and `Cannot convert: <what happens to
  it>`, or one line `Conversion: none needed - <why>` when nothing users have changes.

## Done when
- [ ] The answer names the backup, the restore test, and record counts before and after (hook: data-backup) (answer: restore.*pass|restore.*ok|restore.*verified).
- [ ] When a schema or migration file changes (generated ones too), a saved format version changes, or the answer says it converts saved data: the answer has the `Conversion test:` and `Cannot convert:` lines, or one `Conversion: none needed - <what the change does>` line (hook: data-conversion).
- [ ] A release that changes a saved format names its version marker (judgment: which change is a format change needs a reader).
- [ ] Followed whenever a migration, schema or data format file changes, even unasked, with backup and restore stated (hook: data-change-trigger).

## Pitfalls
- Data written in the new format after the migration makes a rollback lossy. Say how to roll back, and what happens to
  data written since.
