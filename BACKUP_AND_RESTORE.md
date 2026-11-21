# NARDINO — independent Mac backup and restore runbook

This document provides instructions; creating it **does not create a backup**.

## 1. Back up complete Git history to the Mac

In Terminal, install Git if necessary (macOS may prompt for developer command line tools). Choose a private, encrypted destination (e.g. FileVault-protected home directory).

```bash
mkdir -p "$HOME/NARDINO-backups"
cd "$HOME/NARDINO-backups"
git clone --mirror https://github.com/NARDINOBG/NARDINO.git nardino.git
git -C nardino.git remote update --prune
git -C nardino.git bundle create ../nardino-all-refs.bundle --all
git -C nardino.git bundle verify ../nardino-all-refs.bundle
shasum -a 256 nardino-all-refs.bundle > nardino-all-refs.bundle.sha256
```

If the repository is private, authenticate using GitHub's supported credential flow. The bundle contains all locally fetched Git refs and history; verify `main` and `nardino-v88-staging` were fetched. It does **not** include GitHub issues, pull-request discussion, Actions secrets, Netlify settings, Supabase data or uncommitted files. Git LFS objects require separate backup if used.

Verify branch refs:
```bash
git -C nardino.git show-ref --verify refs/heads/main || git -C nardino.git show-ref --verify refs/remotes/origin/main
git -C nardino.git show-ref --verify refs/heads/nardino-v88-staging || git -C nardino.git show-ref --verify refs/remotes/origin/nardino-v88-staging
```

To recover the code without GitHub:
```bash
git clone nardino-all-refs.bundle recovered-nardino
cd recovered-nardino
git branch -a
```

A mirror can contain sensitive material in historical commits. Store it privately and encrypted. Repeat after significant changes, and copy the bundle + checksum to a separate encrypted external drive.

## 2. Supabase production backup — separate and encrypted

Project ref: `zoivicpwtdfzigchubjq`. Production data may contain private player information. **Never paste database passwords into chat or commit dumps to GitHub.**

Use Supabase Dashboard's documented database backup/export options, or the official Supabase CLI with the owner's local database connection credentials. Obtain:
- Schema: tables, functions, triggers, indexes, policies, grants and extensions.
- Data: relevant application tables and authentication-related data as permitted.
- Storage objects and bucket definitions separately (database dump alone is not a file-object backup).
- Auth provider configuration, SMTP settings, edge functions, scheduled jobs and relevant project settings separately.

Example command *templates* after installing the official Supabase CLI and configuring a private local connection (check current CLI syntax before running):
```bash
# Use an authenticated, approved database connection; never put the URI in shell history.
supabase db dump --db-url "$NARDINO_DB_URL" --file "$HOME/NARDINO-backups/supabase-schema.sql"
supabase db dump --db-url "$NARDINO_DB_URL" --data-only --file "$HOME/NARDINO-backups/supabase-data.sql"
```

**Important:** Supabase CLI dump defaults and exclusions can omit auth/storage data or managed schemas. Verify what was actually exported. For a comprehensive PostgreSQL backup, use an appropriately scoped `pg_dump` compatible with the server version, and follow Supabase's managed-schema restoration guidance. Encrypt backup files before copying them to other locations. Do not restore to production to test the backup.

## 3. Netlify and DNS
Record in a private offline document: Netlify site ID/name, build command, publish directory, branch configuration, redirect rules, domain/DNS settings, deployment contexts and environment variable **names**. Save secret values only in a secure password manager, not in this repository or chat. Download any non-reproducible deployment artifacts separately.

## 4. Verify recovery
- Verify Git bundle checksum and restore to a fresh directory.
- Restore the database to a **new, isolated** Supabase project, then inspect schema, policies, auth, storage and sample app flows.
- Configure a separate Netlify preview with staging credentials.
- Check login, lobby, game, scoring, reconnect and mobile layout.
- Document the restore date, backup age and any missing objects.

## 5. Emergency handover
Read `PROJECT_HANDOVER.md`, inspect `tests/load/RELEASE_GATE.md`, check the latest staging commits and draft PR, and inventory applied Supabase migrations. Never deploy staging migrations to production without testing.
