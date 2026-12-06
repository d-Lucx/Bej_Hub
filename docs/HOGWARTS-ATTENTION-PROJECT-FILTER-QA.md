# Independent QA for the attention desk project filter

The separate Codex reviewer `/root/attention_filter_sequential_qa` reviewed patch SHA-256 `6ee00869c2f18d3991838bad83dd8ff51e6ed8c193006283c79d687723aee6a6` after development finished. The patch is based on the five sealed research inputs. The reviewer inspected the scoped files and made no app changes.

**Verdict: passed for the exercised checks.** The reviewer independently passed all seven attention tests. They verified the exact patch digest and inspected pagination, identity binding, and the unavailable-project branch.

A fresh headless Chrome session ran against the isolated synthetic preview at a 360 px viewport with reduced motion enabled. All projects showed two attention items. Keyboard selection narrowed each project to one item and kept the category selection. Separate QA gave an empty category in Bej Hub and one matching brief in Bej Secretary. Using Space on **Open brief** selected the correct workspace and focused its task article while preserving the attention filter. Home restored All projects without changing the editor selection.

The browser fixture did not exercise a project with zero briefs, a removed project, duplicate-ID focus collisions, or Show more beyond 12 briefs. Empty and missing project scopes, repeated IDs, count reconciliation and non-mutation have automated coverage. Pagination and duplicate focus handling were inspected in source.

This QA ran in a fresh Codex collaboration session on synthetic data. Native Hub development and native Hub QA remain pending.

## Browser verification of the native Development candidate

The browser fixture verified Development change SHA-256 `ee4c1007adee959fe848053fa51406e5949bab10a11794fc0a9a61ecdd3111b2` and candidate `change-workspace:19ecc981c86301f1b0608df9ae9c47e733a43d9d294d810dfbd10294243dafa1`. It bundled the exact sealed Attention Desk, Project Board and attention derivation modules, served the exact candidate stylesheet, and used installed repository support modules. The bundle SHA-256 was `b4b5edbf2e1dc06e94967ee7e31d8ca3b81476e75543bef393ca4820605b84fe`. The stylesheet SHA-256 was `f1c86b6d600461e0e7ed249fff18c2f4a5598a04677f69c0a6ddffa92a709f78`.

A disposable headless Chrome profile verified the labeled project picker with keyboard input, 13 scoped Alpha briefs across two pages, a combined Beta and Separate QA selection, and exact Beta task focus when Alpha has the same task ID and title. Empty and removed projects kept zero counts and no visible rows. The attention panel fit at 360 × 800 with reduced motion enabled. The fixture only served synthetic project reads and observed no writes. Preview mode issued no requests.

The sealed candidate resets the category to **All** when switching projects. This differs from the behavior observed in the earlier collaboration preview. The browser evidence covers the synthetic fixture, with repository support modules and mocked project reads. Live owner authorization and production packaging were outside this run.

Run from the Hub checkout with `node --experimental-sqlite --env-file=.env --import tsx scripts/hogwarts-qa-browser.ts <development-run-id> <exact-change-digest> <absolute-chrome.exe-path>`.

## Project identity guards in the working checkout

The shared project transition rejects duplicate project IDs across the board and duplicate brief IDs within the destination project, including Secretary imports. Brief IDs can still repeat across different projects. The board validates those identities before accepting a refresh or save response. When validation fails, the board clears the displayed records, disables project actions and focuses an alert that directs the owner to refresh.

The synthetic Chrome fixture verified rejected project and brief duplicates on refresh, a rejected duplicate brief in a successful save response, and recovery on a valid refresh. It also verified that a repeated brief ID across two projects focuses the right brief and that the existing category selection is retained when changing projects. The working checkout browser bundle SHA-256 was `00bf71654822e6ad22159133b40ccc2cec43b07d05c1f52fac2d6d5ca6fed0c4`. The private project journal replayed through revision 13 with valid IDs. The execution ledger stayed idle at revision 367.

Run the working checkout fixture with `node --experimental-sqlite --import tsx scripts/hogwarts-qa-browser.ts --identity-boundary <absolute-chrome.exe-path>`.

All 389 Hub tests passed with native Windows permissions. Core, web and strict browser-runner TypeScript checks also passed.

## Approved local release and pilot closeout review

The owner approved deployment of the identity guards. Hub built the current checkout as `fDh8nPI2u0GB1bLEb4KRQ` and started it on `127.0.0.1:3000`. The build kept the previous 28-entry app route inventory. The live server returned HTTP 200 for `/hogwarts`, `/hogwarts/research`, and the production JavaScript chunk containing the guard. Anonymous projects and research-handoff requests each returned HTTP 401 with `private, no-store` and an error-only payload. The authenticated owner-browser flow remains open for acceptance.

The previous build `di6m92K_w4fl7RoUOJnid` is retained in `tmp/project-identity-release-rollback`. The release process and smoke checks are recorded in `data/diagnostics/hogwarts-private-owner-process.json`. Secretary and Discord kept their separate lifecycles.

A read-only check reopened the exact sealed Development proposal and the QA retry report after deployment. The sealed proposal is still proposed, and QA retry `qa-36693cbe080287bedd04ce062e0ea118` still records `changes_requested`. The local release contains the tested identity guards and retains category selection when switching projects. The sealed candidate resets that selection. The project journal is at revision 13 and the worker is idle at ledger revision 367. Applying the sealed proposal or starting another native run is a separate owner decision. [Native QA record](HOGWARTS-DEVELOPMENT-LAUNCH-REVIEW.md#native-qa-retry-completed)

## Sealed proposal disposition review

The local terminal now verifies the exact Development proposal and independent QA report against their private records, then compares the five sealed files with the working checkout by SHA-256. It returns repository-relative paths, digests, the recorded verdict and check outcomes. It uses the existing bounded checkout reader and refuses changed repository or vault boundaries.

| File | Candidate changed it | Checkout bytes |
| --- | --- | --- |
| `app/hogwarts/attention-desk.tsx` | Yes | Differ from the baseline and candidate |
| `app/hogwarts/hogwarts.css` | Yes | Differ from the baseline and candidate |
| `app/hogwarts/project-board.tsx` | No | Differ from the baseline and candidate |
| `src/hogwarts/attention.ts` | Yes | Match the candidate |
| `tests/hogwarts-attention.test.ts` | Yes | Differ from the baseline and candidate |

The read-only review SHA-256 is `1e1b86f2798089398e349e0e22ad719f5f4dafc1f2a91a70684e67ecc1408162` at project revision 13 and idle ledger revision 367. The proposal remains `proposed`. The Development and independent QA checks both passed, and the independent QA verdict is `changes_requested`. These hashes describe exact checkout bytes. The earlier browser runs establish the category selection difference between the proposal and the released fix.

All 14 focused tests and the core and terminal TypeScript checks passed. The comparison grants no write or execution authority.

Run from the Hub checkout with `node --experimental-sqlite --env-file=.env --import tsx scripts/hogwarts-qa-disposition.ts <development-run-id> <exact-change-digest> <completed-qa-run-id>`.

### Owner-approved disposition

On November 19, 2026, the owner approved retaining the sealed proposal and QA report as historical evidence and keeping the deployed fix in service. The approved terminal review has SHA-256 `1e1b86f2798089398e349e0e22ad719f5f4dafc1f2a91a70684e67ecc1408162`. A fresh read returned the same digest, proposal state `proposed`, and QA verdict `changes_requested`. This records the owner's disposition in the pilot closeout. The sealed changes were never applied.
