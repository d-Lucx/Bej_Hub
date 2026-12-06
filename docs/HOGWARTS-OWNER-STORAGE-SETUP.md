# Private owner-session storage setup package

Prepared: 2026-11-18. **Applied after owner approval; manual reconnect confirmed.** The owner already approved research and its five-file scope. This package concerns Windows session storage and Hub maintenance only; it does not ask for the research approval again or grant credential staging/model execution.

Reviewed plan SHA-256: `384fcb8bad88c702142284a442409840e739c07b1498a3202a57c5e6d62ef4a7`.
Machine-readable plan: `data/diagnostics/hogwarts-owner-storage-plan.json`.

The existing repository owner-session directory failed the launch privacy preflight. The new proposed directory is:

`C:\Users\Renelyn\AppData\Local\BejHub-Hogwarts\owner`

## Exact proposed actions

1. Create only the fresh `C:\Users\Renelyn\AppData\Local\BejHub-Hogwarts` root and restrict it to the current Windows owner and SYSTEM. Its existing parent-to-root ancestry has passed read-only verification. Create the empty `owner` child with inherited private permissions. Existing roots are refused; existing ACLs are never modified.
2. Set only `BEJ_HOGWARTS_OWNER_DIRECTORY=C:\Users\Renelyn\AppData\Local\BejHub-Hogwarts\owner` in Hub's local environment.
3. Restart only Hub as a maintenance action so it loads that setting. Generate a fresh one-use owner pairing code and let the owner reconnect manually in the browser. Existing session files are retained in their original location; they are not copied, moved or deleted.
4. Re-run the authenticated privacy check before showing a launch decision. Prepare current candidate native evidence and the exact credential-staging/launch preview separately. Do not stage real Codex credentials or start a model as a side effect of this setup.

Secretary, Discord reader/task, vault, Outlook, original owner-session files and Codex authentication remain unchanged. The prepared task approval and sealed five-file snapshot remain separate from launch authority.

## Reviewed implementation and recovery

`node --experimental-sqlite --import tsx scripts/hogwarts-owner-storage.ts plan` writes the review artifact only.

After owner approval of this exact setup, the fresh-directory step is:

`node --experimental-sqlite --import tsx scripts/hogwarts-owner-storage.ts apply --reviewed-digest 384fcb8bad88c702142284a442409840e739c07b1498a3202a57c5e6d62ef4a7`

This command creates/verifies the empty private directories only. It does not edit the environment, issue sessions or restart services. Those maintenance steps remain explicit parts of the package above. A changed plan or pre-existing root refuses application. Partial creation retains empty setup evidence; no credentials are written there.

Rollback: remove the single new environment setting and restart only Hub to use its original owner directory; reconnect if those older sessions have expired. Leave the new private root for explicit cleanup. No other configuration or source note changes are needed.

## Acceptance — 2026-11-18

Fresh root creation and owner/SYSTEM privacy verified; the single environment key was configured. No listener was present before starting Hub on port 3000 with the final production build. Office/pairing pages returned 200, anonymous review returned 401/no-store. The owner confirmed reconnect; one current private session exists and bootstrap was consumed. Original ACL/session files, Secretary and Discord reader were unchanged. Codex credentials were not staged and no Hub model turn started. The original plan digest is retained as approval evidence; rerunning fresh-root apply now correctly refuses the existing root.
