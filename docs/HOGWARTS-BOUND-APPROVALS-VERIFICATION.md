# Exact input approval binding

This increment implements the next controller layer over input preparation. It does not enable a live Codex adapter or claim OS isolation, immutable workspaces, copied-content provenance or hard model/spend enforcement.

## Owner flow

In a local project's **Execution scope & approval** panel, enter the permitted existing files and allocation, select **Preview current files**, review the filenames, sizes and SHA-256 digests, then select **Approve these exact inputs & allocation**. Editing the form or changing the loaded board clears the displayed preview. Synthetic mode continues to record a policy example without reading disk or making requests. No approval starts an agent.

The preview endpoint authenticates the local owner and checks Host/Origin before preparation. Repository comes from the existing project; excluded vault root comes from Secretary's private configuration. Neither root nor manifests are accepted from the browser. Missing/unavailable config, linked/private/vault inputs and imported-source briefs are refused. Imported briefs need explicit selected-context provenance before live approval; manual project briefs must already contain only permitted context.

The approval request contains the reviewed manifest digest. Under the shared project write lock, the controller recomputes task/policy/file/repository/vault bindings and refuses a mismatch. It writes the exact manifest in the same atomic journal entry as the version-2 approval. Historical entries remain version 1; they are not silently upgraded. Exact request replay returns the committed state without rereading files or minting another grant. Unknown saves continue through the existing same-request recovery path.

Task binding includes title, brief, acceptance, source identity, coordination, work state and development/QA evidence. Full policy and excluded vault boundaries are also bound. A replay checks persisted metadata against the task/policy at that historical point without needing today's files. Corrupt/missing/unexpected metadata fails closed. Journal record ceiling is now 64 KiB to accommodate bounded manifests; incoming commands remain capped at 16 KiB.

## Admission

Legacy policy approvals no longer qualify for execution readiness. Bound grants still require all adapter capabilities and a trusted controller input revalidator. Admission revalidates before reserving an attempt and again immediately before invocation, checking authority before/after each awaited revalidation. While a synthetic run is active, failed revalidation cancels it. Existing confirmed-tree-termination and single-use allocation rules remain. No HTTP route supplies adapter capabilities or the callback, and no live driver is configured.

The controller helper `verifyTaskExecution` checks a bound manifest against current task/policy inputs and configured vault exclusions. Future drivers must connect it to their own current authoritative state and isolated workspace; this helper alone is not a tool/file sandbox. Development edits need a sealed input workspace plus controlled artifact collection rather than modifying the approved input snapshot in place.

## Verification

RED→GREEN tests cover missing preview API, stale file/policy/task previews, forged roots/manifests, bound journal persistence/replay, historical-grant refusal, corrupt metadata, current file/vault revalidation, missing admission revalidator, revocation during verification, cancellation after changed inputs and preview-first form rendering. Existing lease/deadline/unknown-termination tests now explicitly use synthetic bound grants and trusted fake revalidators.

Final full pass: **151/151 tests**, no skips/failures. Both core/web TypeScript checks and the production Next.js build pass. An initial web-type check overlapped Next's generated-type cleanup and reported missing `.next/types` files; it passed when rerun sequentially after the build. Tracked diff whitespace check passes.

Fresh independent scoped review found **no blocking correctness/security findings** and independently ran 16 focused tests successfully. Its minor recommendation was interaction coverage beyond static rendering. A disposable browser harness using the real components and Hogwarts styles verified preview-before-approval, form edits, board changes during outstanding requests, stale-response refusal, failed-preview refusal, and parent-board unknown-save recovery preserving the identical command/key/digest. Desktop 1440px and phone 390px were inspected: no horizontal overflow or browser exceptions. Final harness blocks external requests and uses only synthetic in-memory office data; this is not an owner-authorized live acceptance run. Screenshots are private local artifacts under `artifacts/hogwarts/bound-approvals/`.

No owner approval, model invocation, Discord message/registration, vault-note edit, Outlook publication or running-service restart was performed by this increment.
