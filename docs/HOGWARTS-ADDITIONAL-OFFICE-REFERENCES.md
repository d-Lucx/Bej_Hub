# Additional office references — initial review

Reviewed: 2026-11-18. Scope: six owner-supplied repositories' READMEs and root license files, plus two supplied articles. English README variants were read where needed. These are documented claims and design leads, not verified implementations or compatibility evidence. No repository code was installed/executed and no art was copied. README/license blob identities and article retrieval metadata are recorded in [source metadata](reference-audit/2026-11-18-additional-reference-sources.json).

| Reference | Useful documented ideas | Bej Hub disposition |
| --- | --- | --- |
| [Pixel Agents](https://github.com/pixel-agents-hq/pixel-agents/blob/main/README.md) | Tool-driven character animation, waiting bubbles, persistent layouts and context/usage bars. README lists Claude Code support and other engines as roadmap. | Study animation/status mapping and context display; do not assume Codex transport compatibility. Preserve truthful runtime status. |
| [Claude Office](https://github.com/paulrobello/claude-office/blob/main/README.md) | Cross-session command center, boss/subagent hierarchy, floors, event history and persistent event identities. | Useful for Dumbledore's attention desk and future room navigation. Keep Phaser; a different renderer/backend is not required to use these ideas. |
| [Pixel Crew](https://github.com/juinwei7/Pixel-Crew/blob/main/README.en.md) | Official Claude/Codex CLI sessions, persistent workbench, scoped account/model controls, reports and a durable Boss task log. | High-priority future source audit for CLI event normalization and report handoffs. Preserve Hub's existing journal, private login boundary and one-worker limit. |
| [Agent Virtual Office](https://github.com/KbWen/agent-virtual-office/blob/main/README.md) | Report-driven status rings, character inspection, narrow layouts and explicit distinction between ambient animation and real work. | Strong reference for honest Hogwarts status: decoration never proves an active agent. Inspect its architecture before adapting transport behavior. |
| [AgentOffice](https://github.com/harishkotra/agent-office/blob/main/README.md) | Phaser/React office, local Ollama, task/event overlays and furniture interactions. | Closest documented renderer/local-model direction. Autonomous hiring/think loops are not adopted; the README's setup points to a different upstream owner and needs source verification. |
| [Star Office UI](https://github.com/ringhyacinth/Star-Office-UI/blob/master/README.en.md) | Activity zones, compact status bubbles, mobile view, work-log summaries and configurable assets. | Map trusted ledger/activity events to Hogwarts rooms. Do not automatically scan personal memory folders or expose public tunnels. |

## Architecture references

[AI office structure](https://elronnaranja.com/thoughts/ai-office-structure) describes focused roles, scoped tools, one shared brain, a coordinating lead and human approval. It proposes agent-specific lessons, short project-state pages, an index, append-only decisions, fresh task sessions and archived approvals. It distinguishes the visual office from execution and warns that written rules alone are not locks.

Recommended adaptation: Dumbledore coordinates scoped specialists; the owner retains approval authority. Load only permitted role lessons, a compact project index and selected task context. Keep shared policy changes approved and routine lessons within the agent's scope. Treat inbox/reference text as data. Do not copy its unrestricted-Chief default, whole-brain access or installation instructions into Hub. These are design recommendations; vault migration and memory enforcement remain separate work.

[The O2San stack](https://elronnaranja.com/stack/) documents the author's Claude/Codex/Hermes runners, Obsidian brain, skills, connectors and automation tools. Its self-reported scans and tool ratings are not Bej Hub assessments. Keep the existing Codex/Ollama/Secretary/Discord choices; neither automatic provider fallback nor new messaging services are adopted. Token/context exhaustion remains an explicit follow-up, not permission to switch accounts or buy capacity.

## License/source handling

The first five repository root license files identify MIT terms. This does not establish that every bundled sprite/font has those same terms; inspect asset-specific attribution before reuse. [Star Office's license](https://github.com/ringhyacinth/Star-Office-UI/blob/master/LICENSE) separates MIT code from non-commercial art and names third-party character attribution. Existing Hogwarts art remains in place.

No safety, cost-saving or benchmark claim from these pages was independently verified. Source audit and visual prototypes are the next reference-specific work; the active native harness milestone continues separately.

## Requested Caveman skill

The owner separately requested [Caveman](https://github.com/JuliusBrussee/caveman). Read the base [SKILL.md](https://github.com/JuliusBrussee/caveman/blob/a192894723a8f47e7f504c7b5041967ff1f18e55/skills/caveman/SKILL.md): concise answer-first prose, exact technical payload, full sentences for approvals/safety, and no compression of persisted code/docs. Installed only `skills/caveman` at that pinned commit into the owner's Codex skills directory using Codex's bundled skill-installer helper. Preserved upstream license notices and SOURCE.json. No CLI, hooks, proxy, compression engine or model router was installed. No independent token-savings claim is made.

The installed SKILL blob matches `9a94044529e5ee1576361c891b4a271504518e6f`; SHA-256 `415d43518f2b1a9498c15a445d4657117b129ee5e81b19454ce348439cc6672b`. Invoke `$caveman` on the next Codex turn. Hub's isolated agent home does not automatically import new global skills; adding role context remains explicit.
