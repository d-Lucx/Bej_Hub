# Execution input preparation — verification

Date: 2026-11-16 America/Denver. Scope: controller-side preparation, a subset of Phase 2. No live adapter or new execution approval is enabled.

## Implemented behavior

`src/hogwarts/execution-inputs.ts` exposes `prepareExecutionInputs(context)` and `verifyExecutionInputs(context, manifest)`. The trusted controller supplies project/task IDs, a task revision digest, the existing exact-file execution policy, an absolute repository and the configured excluded vault roots. Missing vault configuration fails closed; the module does not discover vaults or read vault notes.

Preparation returns frozen metadata binding:

- Project/task identity and task revision digest.
- Canonically ordered full model/file/tool/time/token/cost policy digest.
- Canonical repository identity and excluded vault-boundary digests.
- Each exact relative input path, SHA-256 content digest, file-identity digest and byte length.
- A digest of the complete manifest.

No source contents, bot credentials or absolute paths appear in the result/error. Digests and relative filenames remain private metadata; hashing is not encryption or permission to publish them. Equivalent file/tool ordering produces the same policy binding. Revalidation refuses changed bytes, file/repository identity, task/policy/vault exclusions or a malformed/tampered manifest.

The reader checks every directory component, including repository/vault ancestors; rejects symlinks/junctions, hard-linked/non-regular files, overlapping vault/repository roots, aliases and existing policy-private paths. It additionally rejects `data`, `node_modules`, `.bej-local`, `.agents`, `.cache`, `.idea` and `.vscode` path segments. Reads use file handles with before/after identity and change checks, plus a final check of earlier files after later reads. Inputs are existing files only: **2 MiB per file, 16 MiB total, 64 files maximum**. It performs no recursive repository scan, model call, command execution, Git operation, network request or persistent content copy.

## Tests and evidence

The initial test run failed because the module did not exist. Additional deterministic tests exposed and then verified fixes for a file changing after hashing while a later file is read, and changed vault exclusions reusing a manifest. Temporary fixtures contain synthetic text only.

Focused coverage: stable frozen metadata; exact content and identity binding; task/project/revision/model/allocation changes; manifest tampering; excluded-root changes; repository replacement; missing/private/overlapping roots; hard links and Windows junctions; concurrent same-file and earlier-file changes; missing/directory/oversized inputs; canonical ordering and aggregate limits.

Windows junction creation is blocked by the restricted test sandbox. These fixture tests were run under reviewed elevated execution, without skips. A mistaken literal byte-count expectation was corrected against the actual UTF-8 fixture; test-only readonly/unknown typing errors were corrected before the final type checks.

The first complete pass recorded **142/142 Hub tests**, no skips/failures, and both TypeScript configurations passed. No UI/runtime import changed; the production build remains the prior Discord increment's recorded pass rather than a freshly repeated claim. Final post-review verification is recorded below.

Independent scoped review found no blocking issue. Its minor recommendation was to use existing private/runtime fixtures rather than relying on missing-file failures. That recommendation was applied; temporarily removing the runtime-path denial now produces the expected failing regression test, and the guard was restored before final verification.

Final post-review results: **142/142 full Hub tests pass, zero skips/failures**; both core/web TypeScript configurations and tracked diff whitespace check pass. Synthetic link tests ran against disposable fixtures with reviewed elevated execution. No live services were started/restarted or modified by this preparation increment.

## Limits and next integration

This is **metadata preflight, not an OS filesystem sandbox**. It cannot guarantee immutability after it returns, defeat every concurrent filesystem race, identify personal content copied into a permitted file, authenticate an approval, or constrain a model process. It neither reads Git history nor claims a clean checkout. The controller must supply the correct complete vault exclusions and only permitted, reviewed task/brief content.

At this increment's checkpoint no application route or live adapter imported the preparer. The subsequent [bound-approval integration](HOGWARTS-BOUND-APPROVALS-VERIFICATION.md) adds authenticated preview, journaled version-2 approvals and admission revalidation. Existing version-1 approvals are not upgraded. Sealed workspaces, persisted run/artifact binding, file-handle/OS boundaries, selected-content provenance and registered checks remain required. Real model/token/cost enforcement, cumulative accounting, process-tree control and independent QA remain open.

This increment marks only input preparation/revalidation code complete. The broad approval-binding, live isolation and Phase 2 exit gates remain unchecked.
