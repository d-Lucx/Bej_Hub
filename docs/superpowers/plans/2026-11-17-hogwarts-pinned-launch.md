# Pinned Codex launch preparation implementation plan

> **For agentic workers:** use superpowers:executing-plans for inline implementation, TDD and one fresh-context review at the end. Preserve unrelated changes; no commits/pushes.

**Goal:** prepare a digest-bound, one-use native research launch from the owner's existing ChatGPT CLI authentication without copying ambient configuration or exposing credentials in review output.

**Architecture:** controller-only review captures bounded canonical executable/auth identities and the immutable RunStart/brief/config digest. Approved preparation revalidates every pin, creates a fresh private CLI home and copies only supported ChatGPT auth bytes. A one-use native job factory checks current authority and launch files before spawning. No model-start route or capability registration is added.

**Tech stack:** TypeScript, Node filesystem/crypto, existing Windows Job Object and restricted MXC config.

**Spec:** master prompt confirmed existing CLI login, observational controls and exact launch approval; research admission bridge plan and runtime contracts.

## Constraints and rulings

- Existing CLI login only; no API key, purchase, new provider, inherited environment or whole-home copy.
- Review/staging are not model-access or OS acceptance evidence. No actual auth copy or model invocation in this increment.
- Controller callbacks are private authority ports, never trusted request fields. A digest is integrity, not permission.
- Keep one worker/admission responsible for native process lifetime; factory preparation starts no process. Actual launch still requires verified registry/evidence/authentication integration.
- Ruling: implement preparation and an approval-gated factory, then leave actual credential/provider acceptance open until the exact pilot package can be assembled. This avoids treating synthetic pins as live readiness.
- Refuse changed/linked/oversized files, reused roots, changed run/brief/config, stale approval and ambiguous auth shapes. Generic errors must not include tokens.

## Tasks

- [x] Write failing tests for deterministic redacted review and exact run/model/brief/config/account pins; implement `src/hogwarts/codex-launch.ts`.
- [x] Write failing tests for denied/no-write preparation, stale/revoked pins, one-use launch, credential/config corruption, source preservation and ambient environment exclusion; implement fresh-home preparation/factory.
- [x] Run focused and full host suite/type checks; independent review and fix regressions. Update checklist/changelog/verification with remaining live gates.

Implementation evidence: new windows-launch-privacy.ts protects and verifies NTFS DACLs before credential writes and startup. Returned review objects are detached from private launch state. Full host suite314/314 and core/web types pass; final independent review recorded in verification. No actual credentials/models or production authority created.

Parent privacy ruling: a protected child DACL cannot prevent replacement by an untrusted writer on its parent. Require current-user/SYSTEM/admin ownership and no untrusted write/delete/DACL allow rule on the immediate staging parent before creation and again at startup. Do not modify an existing parent automatically. Disposable test parents are explicitly protected before fixture creation.

Independent final review: original argv-alias and Windows mode-bit findings resolved; reviewer independently passed11/11 before the parent regression; parent final full suite includes12 launch tests,314/314 overall. Immediate-parent privacy is enforced; complete trusted ancestry verification remains an explicit live registry precondition rather than a path-race guarantee supplied by this helper.
