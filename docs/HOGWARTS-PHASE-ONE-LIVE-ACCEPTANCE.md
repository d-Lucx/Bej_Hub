# Phase 1 live setup and acceptance package

Status: owner approved the setup package, vault configuration and expanded access on November 16, 2026 (Denver). Backups, vault configuration, scoped pairing and live planning/assignment/import are verified. The separately requested 13:00 Manila repeat notification was seen by the owner, survived restart without duplication and was closed through an approved source preview plus Hub evidence. See [live execution evidence](HOGWARTS-PHASE-ONE-LIVE-VERIFICATION.md). The procedure below is retained as the approved setup scope; remaining quiet-hour/remote/source/Outlook/Discord gates are not implicitly complete. No secrets or private note contents belong in this document or Git.

## Non-secret preflight, November 16, 2026

- Secretary configuration exists and names a vault different from the confirmed office vault.
- Confirmed target `C:\Users\Renelyn\Documents\Bej Hub` exists. Directory existence was checked; note contents were not read.
- Secretary's local Python environment and built web entrypoint exist.
- The initial restricted check did not observe listeners. **Correction:** an elevated check before cutover found the existing Secretary service on port 8766. It was identity-verified, backed up and restarted under the approved procedure. Do not infer absence of a process from a restricted port probe.
- Snapshot/planning/reminder grants were not created, rotated or disclosed. Credential values and source note contents were not inspected. Hub/Secretary integration changes are uncommitted source changes, not a claim that running processes have loaded them.
- A later read-only, counts-only check of saved local state found **4 saved plans**, **16 sent / 16 cancelled reminder records**, **no pending reminder records**, and **8 tracked Outlook block ownership records**. No task titles, paths, identifiers, tokens or event bodies were printed. Those ownership records must be preserved and reviewed during reconciliation; this package does not authorize changing Outlook events.

## Proposed exact acceptance scope

1. Back up Secretary configuration, database via SQLite backup and relevant reminder/ownership state to a timestamped **Git-ignored local backup**, with a restore manifest. Stop only the verified Secretary launcher process if active. Do not stop unrelated apps or recording processes. If capture is active, wait for the owner to stop it manually.
2. Produce a local comparison of old/new vault identities, source references, reminder/Outlook ownership and recovery state. Do not publish paths/note titles beyond the selected test task. Review the reconciliation before changing `vaultPath`. Existing source notes stay where they are; no automatic move/copy or checkbox edit is authorized. If existing reminders/owned calendar references cannot safely coexist after cutover, stop and present their disposition before continuing.
3. On explicit setup approval, set Secretary's configured vault to `C:\Users\Renelyn\Documents\Bej Hub`, with a reversible exact configuration delta. A different vault is a distinct source namespace: do not reuse old source identities or credentials silently. Rotate/provision the bridge installation identity deliberately as part of the reviewed reconciliation if needed; preserve old Hub journals as historical records.
4. Build the verified Secretary UI and start it through its normal launcher; start Hub on loopback. Keep automatic recording, model inference, Outlook publication and Discord sends off. Create only the requested snapshot/planning/reminder bridge capabilities. Pair the local owner through its one-use code in the browser; do not print tokens or store browser cookies in evidence.
5. Owner selected a dedicated test task for acceptance. Proposed **new** note `Bej Hub Acceptance\phase-one-check.md` inside the confirmed vault, with exact content for setup review:

   ```markdown
   # Bej Hub acceptance
   - [ ] Bej Hub acceptance check
   ```

   Do not overwrite an existing file. Use a 5-minute estimate and a future allowed Asia/Manila slot. Preview the saved plan in Secretary, assign it in Hub and import/link the selected task. No personal-note context is sent to Codex or a cloud provider.
6. Show the **specific desktop reminder**, exact Manila delivery time and task to the owner before arming. Discord stays off. Arming must be an explicit owner action. Observe one actual desktop delivery; verify its durable receipt, then a service restart/reconnect without duplicate delivery. Disarm only the selected task's pending test reminder when done. Do not shorten quiet hours or resume a paused destination to force a pass.
7. Real quiet-hour/offline behavior needs a controlled clock/quiet-hour window or a naturally observed event. Never label a synthetic boundary test as a live overnight/laptop-sleep pass. Record what was actually observed, the last contact and any unverified elapsed interval. Source edit/deletion and concurrent stale approval checks should use the dedicated acceptance note only, with exact previews and backups before each existing-note edit.
8. Remove only newly created test data if the owner requests cleanup; preserve audit/reminder history and rollback backups. Outlook publication remains unexecuted unless the owner approves a concrete exact batch in Secretary. Discord command registration is a separate external change; `/hogwarts` source definitions alone do not make the command live.

## Approval record and remaining boundaries

- Approved and executed: backed-up vault configuration/reconciliation and service lifecycle changes above.
- Approved and executed: creating the exact new dedicated test note. Existing-note edits/deletion still require an exact preview and approval.
- Approved and executed: new bridge namespace/capabilities and local owner pairing.
- The first approved 09:30 Manila reminder was missed during the outage, with zero attempts. The owner subsequently approved moving only the dedicated task to November 17 at 12:55–13:00 Asia/Manila (November 16 at 21:55–22:00 America/Denver) and arming one replacement desktop reminder. That replacement was sent once; the missed record is preserved.
- Follow-up: 12:55 was sent once but visually unconfirmed. The owner then explicitly requested a separate 13:00–13:05 Manila repeat test (22:00 Denver), confirmed seeing it and approved the exact repeat-note checkbox/Hub-brief closeout. Those actions are complete; historical records are preserved. No other reminder or source change is covered.
- Any Outlook publication or Discord registration/message, each with its own concrete preview. They are not needed merely to test a desktop reminder.

## Exit evidence

Record real owner pairing, same-vault confirmation, plan/assignment/import identity, explicit arm receipt, one actual desktop delivery, restart/reconnect result and no duplicate receipt. Keep identifiers and private delivery details in Git-ignored evidence; public progress documents contain counts/outcomes only. Full Phase 1 remains **open** until required live acceptance is recorded. Phase 2 real runs/artifacts and optional teammate accounts remain separate.
