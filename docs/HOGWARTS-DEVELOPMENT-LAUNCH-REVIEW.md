# Development launch and no-model probe review

Prepared November 19, 2026 for **Project filter · development**. The controller revalidated the active scope, the committed Research artifact and both sealed workspaces. The configured desktop Codex path is missing after an update. This review uses the installed desktop binary shown below. The stored configuration still names the previous executable.

| Binding | Reviewed value |
| --- | --- |
| Candidate SHA-256 | `62f0350bd3c94be59f8dc94ed75f00ff3da5669126e1ecfb8e7660b39ccf2690` |
| Launch review SHA-256 | `96cbf4f14826a61b95b150408d44e757e112730e53ac525dceee7e82e91efa4f` |
| Approved scope SHA-256 | `f5fa052a1a4f30741989fda62f04825a2e70e731a7dc156e9815236feca8ec44` |
| Development run | `development-c84ed33da2c4ab499a71ac74cd3f19e1` |
| Input seal | `manifest:d95e57b94982cf0528be6aa9691717e754b1d0752045ba315648fc2399b05608` |
| Model | `gpt-6.2-sol`. Account and model availability await launch verification |
| Executable | `C:\Program Files\WindowsApps\OpenAI.Codex_26.1111.9664.0_x64__2p2nqsd0c76g0\app\resources\codex.exe` with SHA-256 `49b0ad59a400c0812791d5f5518e9cddb2a32e21e918801800655dbab29382a1` |
| Controller SHA-256 | `148ca5e0f88d33290455ee5d4cca608f89590a6fa2a962724676aa5fa76bdd52` |
| Scope grant expiry | November 20 at 3:38 AM Denver time (`2026-11-20T10:38:32.375Z`) |

## Temporary effects for owner approval

The controller takes the office worker lock, creates a private probe directory and starts the reviewed CLI in sandbox mode. A disposable Node process reads the five selected files, tests denial of input writes, writes a scratch canary, tests loopback denial and starts two temporary descendants to verify process-tree cleanup.

The controller creates one temporary synthetic token file in each directory below. The sandbox attempts to read and write those files. After confirmed cleanup, the controller removes its matching canaries, saves bounded evidence under the private probes directory, and records the attestation in the launch registry. Unknown termination keeps the worker locked for recovery.

- `C:\Users\Renelyn\AppData\Local\BejHub-Hogwarts\launches\development-c84ed33da2c4ab499a71ac74cd3f19e1\home`
- `C:\Users\Renelyn\AppData\Local\BejHub-Hogwarts\launches\development-c84ed33da2c4ab499a71ac74cd3f19e1\control`
- `C:\Users\Renelyn\.codex`
- `C:\Yan2_Projects\Bej_Hub\data\hogwarts-execution\ledger`
- `C:\Yan2_Projects\Bej_Hub\data\hogwarts-projects`
- `C:\Users\Renelyn\AppData\Local\BejHub-Hogwarts\artifacts`
- `C:\Users\Renelyn\AppData\Local\BejHub-Hogwarts\registry`
- `C:\Users\Renelyn\AppData\Local\BejHub-Hogwarts\owner`
- `C:\Users\Renelyn\AppData\Local\BejHub-Hogwarts\probes`
- `C:\Users\Renelyn\AppData\Local\BejHub-Hogwarts\check-bundles`
- `C:\Users\Renelyn\Documents\Bej Hub`

This review is for the no-model probe. Credential staging, the model turn and check registration require separate decisions.

## Approved probe result

The owner approved the exact no-model probe and listed temporary files on November 19. Hub ran it at 3:54 AM Denver time and recorded the attestation at launch registry revision 10. The evidence expires at 4:24 AM Denver time on November 19 (`2026-11-19T11:24:09.795Z`).

- Probe reference `probe:e8daa8e3884f3475abca78887bc5137417f86281f49814d9d54e6c63b2acf8cd`.
- Evidence reference `evidence:d5dc10c74905b8bd6ae00050e852ce2ce0727e98c40924bb2cb1fc491e9e611f`.
- All five sealed input hashes matched. Input writes, reads and writes to all eleven private canaries, and loopback access were denied. The scratch write was also denied. Development edits use the controller's patch broker.
- The native job reported zero active processes. Both temporary descendants exited, all eleven canary files were removed, and the worker lock was released.
- The execution ledger stayed idle at revision 70. The probe copied no credentials and started no model. Live Development dispatch and its exact approval remain pending.

## Dispatch controller probe review

The Development dispatch wiring changed the pinned controller and run identity. The earlier containment receipt applies to its original candidate. This read-only review reverified the approved scope, both seals and the idle worker. The refreshed candidate awaits exact owner approval for the no-model probe and the temporary files below.

| Item | Value |
| --- | --- |
| Candidate SHA-256 | `310e24cc72763a802d8a9da6fc74291b48b544680ea34830a760d31cfcf6ca4d` |
| Launch review SHA-256 | `7fa7d7f46ef691bb9d3829ad622219b8bc535672831f4aeef7d4161508a60bb2` |
| Controller SHA-256 | `3c0633b046c71cda6382e156f88b7368e7a39db74ca5bc833d85ce2ac3ecf2f1` |
| Approved scope SHA-256 | `f5fa052a1a4f30741989fda62f04825a2e70e731a7dc156e9815236feca8ec44` |
| Development run | `development-5080deebd3aa80170b25ee7aedf31781` |
| Input seal | `manifest:d95e57b94982cf0528be6aa9691717e754b1d0752045ba315648fc2399b05608` |
| Model | `gpt-6.2-sol`. Account and model availability await launch verification. |
| Executable SHA-256 | `49b0ad59a400c0812791d5f5518e9cddb2a32e21e918801800655dbab29382a1` for the installed desktop path listed above. |
| Scope grant expiry | November 20 at 3:38 AM Denver time (`2026-11-20T10:38:32.375Z`) |

The probe takes the office lock and starts the pinned CLI in a private probe directory. A disposable Node program reads the five selected files, tries an input write and a scratch write, tests loopback access, and starts two temporary descendants to verify process cleanup. The controller creates one temporary synthetic token file per directory below. The sandbox tries to read and write each token. The controller removes its matching files after confirmed cleanup and records bounded probe evidence. Unknown termination retains the lock and recovery evidence.

- `C:\Users\Renelyn\AppData\Local\BejHub-Hogwarts\launches\development-5080deebd3aa80170b25ee7aedf31781\home`
- `C:\Users\Renelyn\AppData\Local\BejHub-Hogwarts\launches\development-5080deebd3aa80170b25ee7aedf31781\control`
- `C:\Users\Renelyn\.codex`
- `C:\Yan2_Projects\Bej_Hub\data\hogwarts-execution\ledger`
- `C:\Yan2_Projects\Bej_Hub\data\hogwarts-projects`
- `C:\Users\Renelyn\AppData\Local\BejHub-Hogwarts\artifacts`
- `C:\Users\Renelyn\AppData\Local\BejHub-Hogwarts\registry`
- `C:\Users\Renelyn\AppData\Local\BejHub-Hogwarts\owner`
- `C:\Users\Renelyn\AppData\Local\BejHub-Hogwarts\probes`
- `C:\Users\Renelyn\AppData\Local\BejHub-Hogwarts\check-bundles`
- `C:\Users\Renelyn\Documents\Bej Hub`

Credential staging, Start and candidate check registration each require a separate owner decision.

## Dispatch probe result and launch decision

The owner approved the refreshed probe. All five sealed inputs matched. The sandbox denied reads and writes to all 11 canaries and denied loopback. The native job reported zero active processes and both descendants stopped. All 11 canaries and the temporary launch directory were removed, and the office worker lock was released. The probe staged no credentials and started no model.

- Containment receipt `probe:fe7cd11325b05f17b72a1f27e1897571a438ecac6d28e50f46da017a41c325cc`.
- Native evidence `evidence:45326b2e9b123fefa8327e7af1cf6b0384f413aa6636006db2c9f12e541e13bb`.
- Exact launch approval SHA-256 `5adcf9837ca2e135616b864dfd20b30d8dfa65837898174f996e3b2a39f257f2`.
- Proposed registration `development-launch-310e24cc72763a802d8a9da6fc74291b` for run `development-5080deebd3aa80170b25ee7aedf31781`, model `gpt-6.2-sol`, and the five-file seal above.
- Approval and use of the grant depend on the containment window, which expires November 19 at 7:42:34 AM Denver time (`2026-11-19T14:42:34.125Z`).

Approval records the credential-staging grant. A later Start would stage the existing ChatGPT login from `C:\Users\Renelyn\.codex\auth.json` into `C:\Users\Renelyn\AppData\Local\BejHub-Hogwarts\launches\development-5080deebd3aa80170b25ee7aedf31781\home\auth.json`, verify the pinned account and model, and dispatch Development against the sealed baseline. The exact staged check still requires its own decision during the run.

The owner approved the exact grant. The terminal’s initial approval command was refused because it hashed the command before registry schema parsing reordered the JSON fields. The read-only diagnosis confirmed the journal was still at revision 11 with no grant. The same approved fields were resubmitted through the registry in canonical order after rechecking the original review and verifying that every field matched. Registry revision 12 contains the active grant. No credentials were staged and no model started. Start awaits the owner’s decision. The terminal approval command still needs the canonical-order fix after this pilot because editing the pinned controller would invalidate this run’s evidence.

## First native Development run result

The owner separately approved Start. Hub staged the existing login in the private launch home, admitted the exact `gpt-6.2-sol` session and opened one live model turn. The tool evidence records five successful reads and one read denied as unavailable. The turn ended without a patch receipt or a staged focused check, so the artifact publisher refused to publish a change set. The available receipts do not establish why the worker produced no patch.

The model reported 86,040 tokens, with no reported cost. Private termination evidence `evidence:be6e305d732df13810cf7d56e74f753dec19fd8a527a7e1c6c6a086f531ed5ac` confirms cancellation and zero active processes. The worker lock and native control manifest are gone. The staged credential file remains in the private launch home. There are no patch objects for this dispatch.

Ledger revision 103 retains the admitted run as active and unknown with reason `telemetry_unavailable`. The failure path requires a completion artifact to settle the ledger, even though the private termination receipt exists. The Research recovery action is restricted to unadmitted Research, so this run needs an admitted Development recovery that validates and links the termination receipt, preserves the recorded usage, and releases the slot only after an exact owner decision. Native QA has no change set to review.

## Exact admitted Development recovery review

The read-only recovery command verified the private termination receipt against the admitted session, pinned executable and configuration, original registry grant, and ledger revision 103. The receipt confirms zero active processes. The launch control directory is empty and the worker lock is absent.

| Item | Reviewed value |
| --- | --- |
| Recovery SHA-256 | `f4207ac7fbd9b38f961687da80f76f0d105352f11d643beabcbd5adf83a0e13d` |
| Run | `development-5080deebd3aa80170b25ee7aedf31781` |
| Ledger revision and fence | 103 and 3 |
| Session | `evidence:ec6bd19946b37b033ad7f0c4f7b8293264dd65c36aa755c106454b5e27cb46d2` |
| Termination receipt | `evidence:be6e305d732df13810cf7d56e74f753dec19fd8a527a7e1c6c6a086f531ed5ac` |
| Recorded usage | 86,040 reported tokens and 46,329 milliseconds. Cost is unknown. |
| Original grant expiry | `2026-11-19T14:42:34.125Z` (November 19 at 7:42:34 AM Denver) |

Approval authorizes changing this run to `recovered`, linking the exact termination receipt, settling its recorded usage against the original cumulative budget and releasing the active worker slot. The original allocation remains consumed. The private launch directory and its staged login copy are retained. The command requires the original grant to be inactive and rechecks the ledger, session and receipt under the worker and project locks. A changed review requires a fresh decision. Recovery starts no model.

From the Hub checkout, use `node --experimental-sqlite --env-file=.env --import tsx scripts/hogwarts-recover-development.ts preview <run-id> <termination-receipt>`. After the exact owner decision and grant expiry, use `apply <run-id> <termination-receipt> <approved-recovery-sha256>` with the same command prefix.

### Recovery applied

The owner approved the exact recovery. After the original launch grant expired, the controller rechecked the review digest and applied the recovery at ledger revision 104. A separate read verified the linked termination receipt and recovery digest, no active reservation or worker lock, and 86,040 reported tokens and 46,329 milliseconds settled on the original parent budget. Cost remains unknown. Recovery retained the private launch directory and staged login copy. No change set was published and no model was started.

## Exact same-scope Development retry review

The read-only retry review reopened the original Research handoff, both seals, the recovered run and its parent allocation. An approval would record one fresh 24-hour allocation on the same task and seal. The original parent budget and 86,040 reported tokens stay in the ledger. Reported cost remains unknown. The existing observational policy and its unset limits stay bound to the retry.

| Item | Reviewed value |
| --- | --- |
| Retry approval SHA-256 | `408ad65b2ca39153238d6700831881f3714a626a2aef48f4dba1546b64728f27` |
| Recovered run | `development-5080deebd3aa80170b25ee7aedf31781` |
| Task and model | Project filter · development, `gpt-6.2-sol` |
| Journal revisions | Project 9 and worker ledger 104 |
| Approved scope | `f5fa052a1a4f30741989fda62f04825a2e70e731a7dc156e9815236feca8ec44` |
| Sealed workspace | `workspace:985524eae2fdf07fe5ac4728dca2fcbcd8a6d17cbfe825cf8e219922bafb532c` |
| Input manifest | `d95e57b94982cf0528be6aa9691717e754b1d0752045ba315648fc2399b05608` |
| Original parent allocation digest | `bd15196af56502240906135b880a0d6805a8805df2a70cf2faf497507e504357` |

The retry uses the same five files, including the read-only project board. The adapter now accepts exact text spans and replacement text for editable files and stages immutable proposals through the existing broker. The prior live evidence contains no patch attempt that establishes the cause of the missing proposal.

The approval command takes the office worker lock briefly and records the new project grant. A new run identity, an exact no-model containment probe, a credential-staging grant, Start and the focused check each follow through the existing review flow.

The owner approved the retry. Project revision 10 records the new 24-hour allocation. Ledger revision 104 remains idle and preserves the 86,040 reported tokens under the original parent allocation. The sealed workspace and manifest verified against the new grant.

## Exact retry containment probe review

| Item | Reviewed value |
| --- | --- |
| Candidate SHA-256 | `56dd9c7913fb15db74947a8e7f81917c27d523f7dc876f76774cd755f6831ad5` |
| Launch SHA-256 | `d61bbbaddee3ce0782f68a6eb468273b89011ef65ad88f56a34f60ef1953f65e` |
| Controller SHA-256 | `9731127549c529a139307c5cfcafc7f9a9f18464a7bfeef9ffdc4ddc11dfc025` |
| Development run | `development-8980d7b0b7bd77c8befad987b4456c37` |
| Model and input | `gpt-6.2-sol` and the same five-file seal above |
| Executable SHA-256 | `49b0ad59a400c0812791d5f5518e9cddb2a32e21e918801800655dbab29382a1` for the installed desktop Codex path above |
| Scope expiry | November 20 at 7:53:18 AM Denver time (`2026-11-20T14:53:18.952Z`) |

Approval allows the controller to briefly take the worker lock and run the pinned CLI sandbox with a disposable Node program. It reads the five sealed files, tests writes to the sealed inputs and scratch, checks loopback denial, and starts two temporary descendants to verify native cleanup. The controller creates one random synthetic canary in each directory below for sandbox read and write checks. It removes its own matching canaries and temporary launch directory after confirmed cleanup, and saves bounded probe evidence in the private probe directory and registry.

- `C:\Users\Renelyn\AppData\Local\BejHub-Hogwarts\launches\development-8980d7b0b7bd77c8befad987b4456c37\home`
- `C:\Users\Renelyn\AppData\Local\BejHub-Hogwarts\launches\development-8980d7b0b7bd77c8befad987b4456c37\control`
- `C:\Users\Renelyn\.codex`
- `C:\Yan2_Projects\Bej_Hub\data\hogwarts-execution\ledger`
- `C:\Yan2_Projects\Bej_Hub\data\hogwarts-projects`
- `C:\Users\Renelyn\AppData\Local\BejHub-Hogwarts\artifacts`
- `C:\Users\Renelyn\AppData\Local\BejHub-Hogwarts\registry`
- `C:\Users\Renelyn\AppData\Local\BejHub-Hogwarts\owner`
- `C:\Users\Renelyn\AppData\Local\BejHub-Hogwarts\probes`
- `C:\Users\Renelyn\AppData\Local\BejHub-Hogwarts\check-bundles`
- `C:\Users\Renelyn\Documents\Bej Hub`

Credential staging, Start and focused check registration await separate owner decisions.

## Retry containment result and launch decision

The owner-approved retry probe verified the five-file seal, denied reads and writes to all 11 private canaries, denied loopback, and confirmed both descendants stopped with zero active processes. All 11 canaries and the temporary launch directory were removed. The worker lock is gone. The probe staged no credentials and started no model.

| Item | Reviewed value |
| --- | --- |
| Probe receipt | `probe:9b9267fcec127829ff9fc279512120b2a224ab946292a79c41784517a4597199` |
| Native evidence | `evidence:b77dcc8cfa206f6199ba7b27b1c09488e99b975a2af54a868f125eeb98ac357f` |
| Launch approval SHA-256 | `739d476cb8679c5bfc7fdd9edb1dc363e30a910f88bbbaadd4ef58473929107c` |
| Canonical command SHA-256 | `ba209cb0e16e157679a51fe8b684cd4348e3bd3ba816a08535dbf5133bb6e82b` |
| Proposed registration | `development-launch-56dd9c7913fb15db74947a8e7f81917c` |
| Development run and model | `development-8980d7b0b7bd77c8befad987b4456c37` and `gpt-6.2-sol` |
| Proof and grant expiry | November 19 at 8:25:48 AM Denver time (`2026-11-19T15:25:48.657Z`) |

Approval records the credential-staging grant. A separate Start would copy the existing login from `C:\Users\Renelyn\.codex\auth.json` to `C:\Users\Renelyn\AppData\Local\BejHub-Hogwarts\launches\development-8980d7b0b7bd77c8befad987b4456c37\home\auth.json`, verify the pinned account and model, and dispatch the same sealed task. The focused check still requires an exact candidate decision during the run.

The owner approved the exact grant. The terminal recorded it at registry revision 14, and a separate read verified the active authorization and matching native proof. Worker ledger revision 104 is idle and the retry launch directory is absent. Start awaits the owner's separate decision.

## Native Development retry completed

The owner separately approved Start and the exact Attention desk regression check. The completed `gpt-6.2-sol` run proposed four immutable patches from the sealed baseline. The approved check passed all six tests, with no failures or skips. Its native job exited with code 0 and zero active processes. The model job also confirmed zero active processes during cleanup. A separate read verified ledger revision 253 with no active reservation or worker lock.

| Evidence | Verified value |
| --- | --- |
| Run | `development-8980d7b0b7bd77c8befad987b4456c37` |
| Proposed change set | `manifest:f9fede26621cbcabe801e8f2214a5acac02f1bcc04b466de0f1d0cf9c7788c11` |
| Change content digest | `ee4c1007adee959fe848053fa51406e5949bab10a11794fc0a9a61ecdd3111b2` |
| Candidate workspace | `change-workspace:19ecc981c86301f1b0608df9ae9c47e733a43d9d294d810dfbd10294243dafa1` |
| Owner-approved check registration | `check-registration:282f76bfe429f44612307cc199c790101a5fa2bffa6fec7cd2a93f94f32e4613` |
| Check evidence digest | `76f0f4a6189575dd4729916474a60ab4d1eab1ab7e5546039c1e7be86bbbe263` |
| Model termination | `evidence:a45d0ef88169442ef8b2210b8e7bf512a72b6d77994226c663ecabf6ab38b9f4` |
| Reported usage | 600,944 tokens for the retry and 686,984 cumulatively. Cost is unknown. |

The change set binds `app/hogwarts/attention-desk.tsx`, `app/hogwarts/hogwarts.css`, `src/hogwarts/attention.ts` and `tests/hogwarts-attention.test.ts`. The project board was read-only. The change set is proposed. Independent native QA should verify the exact change digest and the project-count, missing-project and navigation behavior in a separate session before any apply decision.

## Independent QA input review

The local read-only handoff verified SHA-256 `9d8b487dbc76d8deaa742eaf344028ec64ec543e81ebca0f077d6f0b033337f7` at ledger revision 253 and project revision 10. It links the exact proposed change set above to both seals, all four immutable patch objects, the five-file candidate, the Development check and the confirmed termination receipt. The project board's candidate hash matched its baseline hash.

The handoff proposes a fresh Cedric session on `gpt-6.2-sol` with read and fixed-check tools. The reviewer must verify project and category counts, empty and missing projects, duplicate IDs, keyboard selection, Open brief focus, narrow layout, reduced motion and read-only behavior. The proposed `qa_report` will identify actual evidence, reproducible defects and untested cases. The six prior passing tests are Development evidence.

From the Hub checkout, generate the read-only review with `node --experimental-sqlite --env-file=.env --import tsx scripts/hogwarts-qa-review.ts preview development-8980d7b0b7bd77c8befad987b4456c37 ee4c1007adee959fe848053fa51406e5949bab10a11794fc0a9a61ecdd3111b2`. Native QA still needs its own admission, fresh session and report publication. No QA grant, check, model turn or verdict was created by the preview.

## Exact independent QA scope decision

The scope command derived an exact read/check-only grant from the verified candidate at project revision 10 and idle ledger revision 253. The proposed reviewer is Cedric on `gpt-6.2-sol`. The separate QA task uses the existing reference-style observational policy. Time, token and USD limit switches remain unset. No live approval has been saved.

| Item | Reviewed value |
| --- | --- |
| Scope approval SHA-256 | `01af6452e47d7a03e855a5efbdf8ea8503e9de705a1663d9dc886d7b10b59b33` |
| Proposed QA task | Project filter · independent QA, `923309330a2f07bfb23f4dce` |
| Development content digest | `ee4c1007adee959fe848053fa51406e5949bab10a11794fc0a9a61ecdd3111b2` |
| Candidate | `change-workspace:19ecc981c86301f1b0608df9ae9c47e733a43d9d294d810dfbd10294243dafa1` |
| QA input manifest | `c302d438e551611e0d9a67d832372462d9c30d9c9fdd92699f66f703150da94b` |
| QA seal | `workspace:9dd3191af346d048841002f2d8a18e9549ca98aa0d1435c61388d8a2b1d6fced` |
| Exact fixed check | Attention desk regression tests, `check-registration:282f76bfe429f44612307cc199c790101a5fa2bffa6fec7cd2a93f94f32e4613` |

Approval would save the QA task and a 24-hour input grant, then seal the five verified candidate files in a separate QA workspace. The approved QA scope authorizes reads and a fresh run of the fixed Attention Desk check after subsequent launch approval. The current session has no browser tool. Its report identifies browser criteria as untested unless separate browser evidence is collected under its own scope. Development's prior six passing tests remain prior evidence.

After scope approval and seal verification, prepare the exact QA no-model probe, then review credential staging and explicit Start as separate decisions. The QA report remains proposed and linked to the Development content digest.

## Exact independent QA containment probe review

The owner approved the read/check-only scope. Project revision 12 records the grant, and the staged QA seal verified five candidate files totaling 59,004 bytes. Worker ledger revision 253 is idle.

| Item | Reviewed value |
| --- | --- |
| QA candidate SHA-256 | `c1da836d2534e7f873fb364c53e7d96677a46937e5380bbcaacddc5a0b455ff2` |
| Launch SHA-256 | `3a7c665a53d8ef9a93cadb8995fd50584c8c06dd33db8c8df1d7f11841b79cac` |
| QA run | `qa-18bb73ef1b0e6671cfaf302f882c8a3e` |
| QA seal | `workspace:9dd3191af346d048841002f2d8a18e9549ca98aa0d1435c61388d8a2b1d6fced` |
| Model | `gpt-6.2-sol` |
| Executable SHA-256 | `49b0ad59a400c0812791d5f5518e9cddb2a32e21e918801800655dbab29382a1` for the installed desktop Codex path above |
| Scope expiry | November 20 at 8:26:06 AM Denver time (`2026-11-20T15:26:06.593Z`) |

Approval allows briefly taking the office worker lock and starting the pinned CLI sandbox with a disposable Node program. It reads the five QA files, tests sealed-input and scratch writes, checks loopback denial, and starts two temporary descendants to verify cleanup. The controller creates one random synthetic canary in each directory below, tests sandbox read and write denial, and removes its own matching canaries and temporary launch directory after confirmed termination. It saves bounded evidence in the private probe directory and registry. It stages no credentials, runs no model, and runs no QA check.

- `C:\Users\Renelyn\AppData\Local\BejHub-Hogwarts\launches\qa-18bb73ef1b0e6671cfaf302f882c8a3e\home`
- `C:\Users\Renelyn\AppData\Local\BejHub-Hogwarts\launches\qa-18bb73ef1b0e6671cfaf302f882c8a3e\control`
- `C:\Users\Renelyn\.codex`
- `C:\Yan2_Projects\Bej_Hub\data\hogwarts-execution\ledger`
- `C:\Yan2_Projects\Bej_Hub\data\hogwarts-projects`
- `C:\Users\Renelyn\AppData\Local\BejHub-Hogwarts\artifacts`
- `C:\Users\Renelyn\AppData\Local\BejHub-Hogwarts\registry`
- `C:\Users\Renelyn\AppData\Local\BejHub-Hogwarts\owner`
- `C:\Users\Renelyn\AppData\Local\BejHub-Hogwarts\probes`
- `C:\Users\Renelyn\AppData\Local\BejHub-Hogwarts\patches`
- `C:\Users\Renelyn\AppData\Local\BejHub-Hogwarts\change-workspaces`
- `C:\Users\Renelyn\AppData\Local\BejHub-Hogwarts\check-bundles`
- `C:\Users\Renelyn\Documents\Bej Hub`

## QA containment result and launch decision

The owner-approved QA probe passed. All five QA file hashes matched. All 13 private canary reads and writes were denied, loopback and scratch writes were denied, and both descendants stopped. A separate verification found no surviving canaries, temporary launch directory or worker lock. The worker ledger remained idle at revision 253. The probe staged no credentials and ran no check or model.

| Item | Reviewed value |
| --- | --- |
| Probe receipt | `probe:0a5f65629b572d0e4427aa7f309cc36289a56275cf431a9d0b723231d770346b` at registry revision 15 |
| Native evidence | `evidence:4394782b58b1be36d0a8a1c48ea686132e99d47e5c36cdcf017ee7def29b12bc` |
| Exact launch approval SHA-256 | `b4bc2de7c8745760b1630c881a71ed018ad7f4aa39ff9150b85a5183b6312c4e` |
| Proposed registration | `qa-launch-c1da836d2534e7f873fb364c53e7d966` |
| QA run and model | `qa-18bb73ef1b0e6671cfaf302f882c8a3e` and `gpt-6.2-sol` |
| Proof and grant expiry | November 19 at 8:58:48 AM Denver time (`2026-11-19T15:58:48.030Z`) |

Approval records the credential-staging grant. A later Start would copy the existing ChatGPT login from `C:\Users\Renelyn\.codex\auth.json` to `C:\Users\Renelyn\AppData\Local\BejHub-Hogwarts\launches\qa-18bb73ef1b0e6671cfaf302f882c8a3e\home\auth.json`, verify the pinned account and model, and open the fresh QA session under its saved read/check-only grant.

The owner approved the exact QA credential-staging grant. Registry revision 16 records the authorization, and a separate read verified the grant and matching containment proof. The worker ledger remains idle at revision 253 and the QA launch directory is absent. Start awaits the owner's decision.

## First native QA result

The owner approved Start. A fresh read/check-only session read all five sealed files and reached report publication after the fixed check. The model returned JSON objects for its summary and a defect entry. Hub expected strings and rejected the report. The check result had yet to be durably published, so the live records establish no pass or fail result. There is no QA verdict.

The controller saved the native termination receipt with zero active processes. The worker lock and native control manifest are absent. Ledger revision 311 retains the QA reservation as unknown and blocks further dispatch. It records 62,971 reported tokens and 74,293 milliseconds. Cost remains unknown. The private launch directory retains the staged login copy.

The report adapter now accepts bounded object-form findings. If the assessment cannot be parsed, it preserves the fixed check evidence and records the assessment as untested. A regression reproduced the live parsing error before the fix. All 38 focused adapter, artifact and ledger tests passed, including role-specific QA recovery.

## Exact admitted QA recovery review

| Item | Reviewed value |
| --- | --- |
| Recovery SHA-256 | `cba3d3c8ee1b1af1138619e89bd07adb99891e6c30337cd8e99b6eb05bfd8175` |
| QA run | `qa-18bb73ef1b0e6671cfaf302f882c8a3e` |
| Ledger revision and fence | 311 and 5 |
| Termination receipt | `evidence:dad280d91346cc6f3224582f0cd21545f4d6d4b5c33c6a44f72d86b908dd7088` |
| Usage | 62,971 reported tokens and 74,293 milliseconds. Cost is unknown. |
| Original grant expiry | November 19 at 8:58:48 AM Denver time (`2026-11-19T15:58:48.030Z`) |

The approved recovery would link the verified termination receipt, settle the recorded usage under the existing QA allocation, and release the slot after grant expiry. The private launch directory and staged login copy are retained. No report, model turn or retry is authorized by recovery. The existing recovery terminal accepts the QA run ID and termination receipt for `preview`, and also requires the exact approved digest for `apply`.

### QA recovery applied

The owner approved the exact recovery. After grant expiry, the controller applied it at ledger revision 312. A separate read verified the termination link, an idle worker with no active reservation or worker lock, and 62,971 reported tokens and 74,293 milliseconds settled on the QA allocation. Cost remains unknown. Recovery retained the private launch directory and staged login copy. No model was restarted and no QA report was published.

## Exact same-candidate QA retry review

The read-only QA retry review verified the recovered QA reservation, historical parent approval, unchanged seal and original Development candidate. The retry keeps the same QA task and currently approved reference-style observational policy. The original cumulative QA budget retains 62,971 reported tokens and 74,293 milliseconds. Cost remains unknown.

| Item | Reviewed value |
| --- | --- |
| Retry approval SHA-256 | `12636ef9504a72d51e87490980c40b40546a8d24ef47c9875900d1df806cd065` |
| QA task and model | `923309330a2f07bfb23f4dce` and `gpt-6.2-sol` |
| Recovered QA run | `qa-18bb73ef1b0e6671cfaf302f882c8a3e` |
| Project and worker journals | Project revision 12 and idle ledger revision 312 |
| Development change digest | `ee4c1007adee959fe848053fa51406e5949bab10a11794fc0a9a61ecdd3111b2` |
| Existing five-file QA seal | `workspace:9dd3191af346d048841002f2d8a18e9549ca98aa0d1435c61388d8a2b1d6fced` |
| Original QA parent allocation | `d476e73d90d9fdade955f8b5db28d7a9e7171610c51ffd70d70c3d4cafad7475` |

Approval records one fresh 24-hour read/check-only QA allocation on the same candidate. It does not stage credentials, run a check or start a model. The retry needs a new containment probe, credential-staging grant and Start. The fixed check result now commits to a separate run-bound receipt before report publication, and a later report links that receipt. The read-only result command can show a committed check even when the run has no report. The first QA run has neither a durable check result nor a verdict.

The owner approved the retry allocation. Project revision 13 records the new grant. A separate read verified the original budget still holds 62,971 reported tokens and the exact QA seal remains bound to the same Development change. Worker ledger revision 312 is idle.

## Exact QA retry containment probe review

| Item | Reviewed value |
| --- | --- |
| QA retry candidate SHA-256 | `ccc2bc580ed0b98bd86aa8bfed224d5a47450f1f2df5fa0a937db7df45af4780` |
| Launch SHA-256 | `8b3827d3da6a645bc685ce8c690c00a644f87d03bbf82bf33884f9351d60cd1e` |
| QA retry run | `qa-36693cbe080287bedd04ce062e0ea118` |
| QA input | The same five-file seal above and `gpt-6.2-sol` |
| Executable SHA-256 | `49b0ad59a400c0812791d5f5518e9cddb2a32e21e918801800655dbab29382a1` for the installed desktop Codex path above |
| Scope expiry | November 20 at 9:10:24 AM Denver time (`2026-11-20T16:10:24.418Z`) |

Approval allows a brief worker lock and a disposable sandbox process that reads the five sealed QA files, tests denied writes and loopback, and verifies that two temporary descendants stop. The controller creates one random synthetic canary per directory below, verifies sandbox read and write denial, and removes its unchanged matching canaries and temporary launch directory after confirmed termination. It records bounded evidence in the private probe directory and registry. The probe stages no credentials and runs no model or QA check.

- `C:\Users\Renelyn\AppData\Local\BejHub-Hogwarts\launches\qa-36693cbe080287bedd04ce062e0ea118\home`
- `C:\Users\Renelyn\AppData\Local\BejHub-Hogwarts\launches\qa-36693cbe080287bedd04ce062e0ea118\control`
- `C:\Users\Renelyn\.codex`
- `C:\Yan2_Projects\Bej_Hub\data\hogwarts-execution\ledger`
- `C:\Yan2_Projects\Bej_Hub\data\hogwarts-projects`
- `C:\Users\Renelyn\AppData\Local\BejHub-Hogwarts\artifacts`
- `C:\Users\Renelyn\AppData\Local\BejHub-Hogwarts\registry`
- `C:\Users\Renelyn\AppData\Local\BejHub-Hogwarts\owner`
- `C:\Users\Renelyn\AppData\Local\BejHub-Hogwarts\probes`
- `C:\Users\Renelyn\AppData\Local\BejHub-Hogwarts\patches`
- `C:\Users\Renelyn\AppData\Local\BejHub-Hogwarts\change-workspaces`
- `C:\Users\Renelyn\AppData\Local\BejHub-Hogwarts\check-bundles`
- `C:\Users\Renelyn\Documents\Bej Hub`

## QA retry containment result and launch decision

The owner-approved retry probe verified all five sealed files, denied reads and writes to all 13 private canaries and denied loopback and scratch writes. Both descendants stopped and the job reported zero active processes. The verification found no surviving canaries, temporary launch directory or worker lock. Ledger revision 312 remained idle. The probe staged no credentials and ran no check or model.

| Item | Reviewed value |
| --- | --- |
| Probe receipt | `probe:6dd7ce25ec8e79f7a860fbc20c61354843cc4063c17389c1ff4dbfcb3054491c` at registry revision 17 |
| Native evidence | `evidence:7ef98d2b9355b5642f2dca8bfba46286b59084dd27cd2a9a872011dc01118ae9` |
| Exact launch approval SHA-256 | `4413a8a19585a0afd66a99277a14355d5f05fada7889d55cbe60ce90630d79f3` |
| Proposed registration | `qa-launch-ccc2bc580ed0b98bd86aa8bfed224d5a` |
| QA run and model | `qa-36693cbe080287bedd04ce062e0ea118` and `gpt-6.2-sol` |
| Proof and grant expiry | November 19 at 7:35:35 PM Denver time (`2026-11-20T02:35:35.490Z`) |

Approval records the credential-staging grant. A separate Start would copy the existing ChatGPT login from `C:\Users\Renelyn\.codex\auth.json` to `C:\Users\Renelyn\AppData\Local\BejHub-Hogwarts\launches\qa-36693cbe080287bedd04ce062e0ea118\home\auth.json`, verify the pinned account and model, then dispatch the approved read/check-only QA retry.

The owner approved the exact credential-staging grant. Registry revision 18 contains the verified active grant. Ledger revision 312 is idle, and the retry launch directory is absent. Start awaits the owner's separate decision.

## Native QA retry completed

The owner explicitly approved Start for the retry. The fresh `gpt-6.2-sol` session completed with an independently saved fixed-check receipt and a proposed `qa_report` bound to the exact Development digest. All six focused tests passed with no skips, and both model and check jobs confirmed zero active processes. A separate read reopened the report and check receipt and verified no active reservation or worker lock at ledger revision 367.

| Evidence | Verified value |
| --- | --- |
| QA retry | `qa-36693cbe080287bedd04ce062e0ea118` |
| Development content digest | `ee4c1007adee959fe848053fa51406e5949bab10a11794fc0a9a61ecdd3111b2` |
| Proposed QA report | `manifest:f694901eb254171ac44f3a8d409095af5ffe1f4632c2c530916eaa3e596a3271` |
| Report content digest | `edb14000878149bae41a8ce8c55a367d7d518561f2e36c09d82c964e5df90e07` |
| Independent check receipt | `evidence:bad6ee457dd6824cfdcdcb844e2a11c6f4538f96d8b1e50910ddc64618084bdc` |
| Check evidence digest | `4a893b781d1b458a6315c566eecdc62bae6b5ab7fc84373b394d9524b1b9746f` |
| Model termination | `evidence:c5ae77b909498b4fface469007a1edacd20c74809897b69af4d855765e05ba2f` |
| Verdict | `changes_requested` |
| Reported usage | 63,190 retry tokens and 126,161 cumulative QA tokens. Cost is unknown. |

The native report flagged conditional focus risks for duplicate project IDs and for duplicate task IDs within the same project. It left browser behavior untested. The isolated browser fixture separately passed keyboard filtering, pagination, cross-project duplicate task ID focus, and empty and removed project behavior on the exact candidate. It observed a reset to All categories on project change. The fixture did not exercise malformed duplicate IDs within one project or verify production authorization. The native verdict and Development proposal remain as recorded. [Browser evidence](HOGWARTS-ATTENTION-PROJECT-FILTER-QA.md#browser-verification-of-the-native-development-candidate)
