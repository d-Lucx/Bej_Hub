# Lean tests, launch ancestry and authenticated discovery — 2026-11-17

## Test cleanup

Removed or consolidated five cases without removing distinct failure coverage:

| Removed standalone case | Retained coverage |
| --- | --- |
| Research-constructor export smoke | Every adapter behavior test imports and constructs it |
| Direct completed-research success | Actual admission/ledger integration verifies completion, cumulative totals, null cost and exactly one native stop |
| Direct admission-clock calculation | Integration now includes a nonzero preparation gap (100 ms), delayed telemetry and final publication time (250 ms) |
| Initial telemetry sample | Integration checks persisted null tokens while still running; explicit termination test retains missing-completion-evidence rejection |
| Separate mutable-launch-review test | Launch success mutates returned review args/digest before capturing and asserting the actual fixed process arguments |

Independent review requested the preparation gap above so the stronger test would still detect resetting the origin at preparation. Separate tests for cancellation, revocation, damaged evidence, links, permissions and native process termination remain because they protect different boundaries. Other engine/UI/Secretary tests were not removed by title similarity alone. Native fixtures share only an empty protected suite parent, with separate case directories and credentials; the parent ACL no longer needs rebuilding for every case.

## Implementation

`assertWindowsLaunchParent` now reads the complete existing parent-to-drive-root ACL chain in one bounded hidden PowerShell call. Strict snapshots bind path/order, current SID, owner, reparse state and access rules. Untrusted delete/delete-child/permission-change/ownership grants refuse at every ancestor. The immediate staging parent additionally refuses untrusted writes/creation. Ordinary drive-root creation rights and inherit-only rules are handled separately; signed Windows generic access masks are supported. Trusted Windows principals are the current user, SYSTEM, Administrators and TrustedInstaller. Same-account hostile processes and administrators remain outside this boundary.

Launch review pins the resulting ancestry digest. Preparation and one-use startup re-read and compare it, in addition to existing file/config/authority and private owner/SYSTEM DACL checks. No existing ancestor ACL is changed automatically. Full-chain checks are observed snapshots, not locked directory handles or continuous protection against an administrator changing ACLs. Changed or unverifiable evidence refuses.

The ordinary Temp ancestor on this laptop contains delete-capable grants for other SIDs. Read-only inspection detected them; they were not removed or broadened. Disposable credential fixtures therefore use a newly protected suite parent under Local AppData, outside that Temp ancestry, and remove only their own case/suite directories.

Research preparation now performs `account/read` with `refreshToken:false`, requires the exact pinned ChatGPT account fingerprint from workspace routing, then enumerates a bounded model catalog before `thread/start`. Catalog inspection accepts exactly one visible canonical selected model; missing/changed/API-key accounts, hidden/absent/ambiguous selections, repeated cursors and incomplete/excess pagination refuse. Returned discovery evidence omits email, routing details and tokens. It does not prove inference access or start a model. Existing no-model control-plane readiness remains separate and does not require authentication.

## Evidence and remaining gates

Targeted policy/controller/adapter tests and disposable Windows ACL/launch tests pass. Final parent verification: **313/313 full host tests pass**, zero failures/skips; core/web and strict standalone CLI type checks pass. Fresh review independently passes16/16 focused ancestry/controller/adapter cases with no remaining important findings. No UI/routes changed; no new build acceptance is claimed.

No actual credentials were copied, provider/model called, live approval/run/parent budget created, vault/Outlook changed, message sent, or service restarted. Live registry assembly still must supply the exact account/run/brief/profile/grant ownership and persist native/discovery evidence. The owner-requested exact launch package is still required before real credential staging/model execution. Development/check tools, fresh QA and live recovery acceptance remain open.
