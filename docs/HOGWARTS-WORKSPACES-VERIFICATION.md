# Sealed input snapshots — verification

Date: 2026-11-16 America/Denver. This is controller-only workspace materialization. It does not activate an agent, approve a task or establish an OS sandbox.

## Implemented

`captureExecutionInputs` reuses the existing bounded file-handle reader. The same reads produce both digests and captured bytes; content is returned only after the entire current manifest matches the expected approved digest. Metadata-only preparation retains its existing response. Input/source contents are never returned through an HTTP route or placed in an approval/error record.

`sealExecutionWorkspace(context, manifest)` creates a private, exact-file snapshot. The controller validates the context and expected manifest before creating storage, captures only permitted bytes, writes fresh files with exclusive creation, syncs their handles, validates the complete staged tree, then publishes it through one directory rename. The seal contains the input manifest; the opaque `workspace:<sha256>` reference hashes that exact envelope. The returned receipt contains only the reference, manifest digest and file/byte counts.

Default storage is Hub's ignored `data/hogwarts-execution/workspaces`. An internal directory override exists for synthetic tests/configuration; no browser/model can supply it. Storage aliases/junctions, vault overlap and stores enclosing the source repository/selected files are refused. Hub's excluded private data subdirectory is allowed, without becoming an input. There is no Git-history/dependency/environment/full-directory copy.

`verifyExecutionWorkspace` validates the expected digest/reference, exact seal and entire allowed tree. It refuses missing/extra/corrupt files, extra empty directories, links/hard links, wrong identities during reads, malformed metadata and oversized input. Files, seal metadata and directory listings are rechecked after all reads to catch an earlier input changing during later verification. Reusing a published snapshot verifies it; corruption is not silently repaired. Original source edits after capture do not alter the published baseline; preparing again against a stale approval refuses.

Publication uses a private exclusive lock, separate from the existing execution-worker lease. A busy/unknown lock is preserved for explicit recovery. Failed writes may leave a private `staging-*` directory; staging is never returned as a published workspace, automatically consumed or recursively deleted. Existing corrupt publications are preserved. This is not a competing scheduler and creates no new execution capability.

## Meaning of “sealed” and remaining work

Here, sealed means validated digest-bound publication. It does **not** promise Windows ACL protection, an immutable filesystem, elimination of every adversarial path race, or persistence across power loss. The same OS account can still modify files; a future driver must verify integrity before use and enforce read-only baseline access through the OS/broker. Handle sync and atomic rename are not a transactional run ledger.

This module does not authenticate an approval or check current expiry/revocation by itself. The controller must first load current owner-authorized state, use the existing task/input revalidator, and bind this exact reference to a reserved run. No existing grant becomes a live driver capability. Personal content copied into a permitted manual brief/file is still a provenance issue; imported briefs remain refused by bound-approval preparation.

Writable development scratch, brokered file edits/checks, registered toolchains/dependency inputs, artifact collection, run identities/QA, cumulative budgets, network denial and actual process isolation remain open. Do not point an unrestricted CLI at this directory and treat the snapshot as a sandbox.

## Verification evidence

Initial RED: workspace module/capture were missing. An additional deterministic RED→GREEN test caught an earlier snapshot file changing while a later file was verified; final rechecks now refuse that case. One fixture cleanup used `rm` on an empty directory and was corrected to `rmdir`.

Focused tests cover approved bytes only, stale capture, published-copy independence, idempotent reuse, default private-data placement, busy-lock preservation, corrupt/extra/linked files, wrong references/unsafe stores and interrupted seal publication. Real Windows junction/hard-link fixtures run under reviewed elevated execution because the restricted test sandbox denies junction creation. Fixtures contain synthetic text only; no actual vault, source project or service was used.

Final results: **161/161 full Hub tests pass, zero skips/failures**; both core/web TypeScript configurations and tracked whitespace check pass. The last production build remains the prior approval increment's recorded pass; no UI/route surface changes, so it was not repeated solely for this controller module.

Fresh independent scoped review found **no Critical/Important findings and no deferred minors**. The reviewer independently ran eight non-junction synthetic workspace tests successfully, including private-data placement, busy-lock preservation and interrupted publication recovery. It confirmed the documented limits and absence of a live adapter/HTTP consumer. All ten workspace tests, including actual Windows junction/hard-link fixtures, ran in the parent's full suite.

The shared checklist's malformed em dashes, arrows, section signs and related sequences were repaired as explicitly requested, saved with explicit UTF-8 encoding, and checked for remaining suspicious characters.

Encoding verification corrected 66 malformed sequences: 43 em dashes, four en dashes, seven arrows and 12 section signs. Final strict UTF-8 decoding succeeds with zero suspicious mojibake/replacement characters in the checklist. No source vault note or live service was changed.
