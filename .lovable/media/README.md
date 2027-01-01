# Media Library gate: Phase 1 / Phase 2 dry-run

Existing-media registration and shared selectors are not enabled. All physical
consolidation, permanent deletion and automatic purge remain disabled. The
media_rollout singleton enforces this in the database. The version retention
period is unset and unapproved.

## Safety and rollback

- media_safety_snapshots contains baseline rows for products, both variant
  representations, inventory, Hero, category/style/print metadata and settings.
- Assignment update/delete triggers save previous values. Snapshot rows are
  append-only for application clients; only admins may read them.
- Removal changes an assignment only. Product deletion, Hero replacement/deletion
  and partial upload failure never remove or overwrite physical files.
- Restrictive storage policies block authenticated deletion/overwriting of both
  protected buckets even if a permissive admin policy allows it.
- Roll back a bad **assignment** using its snapshot media fields only. Never
  restore an entire old product/inventory row over newer price/weight/stock data.
  Hero recovery uses that slide's saved settings and existing file locators.
- Code rollback must retain physical-file protection until separately approved.
  Registration has not happened, so there is no asset registration to undo.

## Repeat the dry-run

Use the read-query tool with dry-run-input.sql. Save its audit_json result as JSON
outside the project, then run:

```text
python3 .lovable/media/dry-run.py /tmp/media-audit/input.json /tmp/media-audit/results
```

The script only reads local files and this app's existing image delivery URLs.
It downloads in sequence, hashes in 64KB chunks, saves a checkpoint after every
file and reuses successful results with unchanged storage metadata. Errors are
retried on rerun. No registration, copying of originals, database writes or
external processing happens. For a larger catalogue, page each SQL source by
stable primary key before combining the input; this first gate has 155 objects.

Inspect report.json and summary.json before any registration. Candidate asset
groups, code usages and apparently unused files need review; historical/external
consumers are not inferred. Static/CDN delivery images are not guaranteed to be
original uploads. Embedded print logos are recorded separately. Duplicate savings
are exact-byte candidates only, not a promise of safe deletion.

## Next gate, not yet implemented

Owner reviews the report before existing-media registration and remaining phases.
Unlimited folder selection with sequential batches, shared original-byte
preservation, Storage Overview, video UI/posters, Suggested Images, selectors,
CSV media references/reports, and recovery UI are still to be implemented.
Original-preservation rules must be changed together across every entry point;
the current upload transforms remain unchanged at this first safety gate.


## Approved registration and review workspace

Registration is complete without physical changes. See registration-results.md for the current interface, reconciliation, verification and outstanding acceptance scope. Shared reuse is enabled only for the administrator review gate; all destructive flags remain disabled. A registration run may be hidden/restored through the private media_registration_visibility operation; this never deletes metadata, files or assignments. Unassigned assets remain indefinitely.
