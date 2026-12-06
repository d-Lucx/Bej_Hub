# Research runtime assembly implementation plan

> Use superpowers:executing-plans, TDD and one fresh-context review. Preserve unrelated work; no commits, actual credential copy, models, messages or service changes.

**Goal:** connect the existing pinned launch, research adapter, scoped snapshot broker, private artifact store and authoritative one-worker admission without introducing a second scheduler or HTTP dispatch route.

**Design:** a controller-only runtime owns a single immutable RunStart, exact brief/profile/adapter identity, parent allocation, a random private broker credential and grant lifecycle. Review verifies actual task/input/snapshot roots and returns the pinned launch digest. Execute requires a trusted exact-registration approval check, reserves through the existing lease, prepares native launch outside the project lock, then releases only after durable running admission. Reads require the actual active running ledger/session and current approval; store callbacks enforce scope while reserved/running. Native exit and controller completion invalidate broker access. Output remains a proposed artifact; QA/completion authority is separate.

**Constraints:** research/read_files only, existing CLI login, explicit observational controls, <=6 minutes, one worker. Exact brief ref must match its bytes. Model input root must be the verified sealed workspace inputs. Controller private directories and configured vault roots are denied by generated config. Trusted registration checks must authenticate the owner launch digest/profile plus current native/MXC evidence; a matching digest by itself is no authority.

## Tasks

- [x] RED/GREEN: controller integration with real isolated project approval, sealed inputs, ledger, broker and artifact DB plus fake contained RPC/native process; prove reserve/start ordering, read receipt/content, proposed artifact and final measured settlement.
- [x] RED/GREEN: absent exact registration approval or mismatched brief/root/identity refuses before native/credential writes; private grant never leaves runtime. Cover revocation during output and one-use cleanup through meaningful integrated checks, retaining existing low-level tests rather than duplicating them.
- [x] Independent review, final full host suite/core/web/CLI types; update checklist/changelog/evidence. Actual profile/probe registry storage, owner operator package, credential staging approval and real provider/pilot acceptance remain explicit gates if not implemented here.

Verified2026-11-17:318/318 full host tests, zero failures/skips; core/web/strict CLI types pass. Requested unfinished review subagent completed and independently passed5/5 integrated cases across its runs. Migration-loss failure was reproduced before adding active migration assertions to full scope and ledger checks. Actual production ledger remains revision0/empty with no worker lock; no real credentials/provider/model/service/message/vault changes. [Evidence](../../HOGWARTS-RUNTIME-ASSEMBLY-VERIFICATION.md).
