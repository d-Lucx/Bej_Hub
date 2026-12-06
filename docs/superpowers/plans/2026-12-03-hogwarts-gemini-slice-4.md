# Hogwarts Gemini Slice 4 Implementation Plan

- [x] Port the pinned castle, materials, rigs, waypoint graph, map, overlays, and synthesized audio. Verify all floors and renderer cleanup.
- [x] Mount Three.js client-only. Keep the current office and Phaser view available from the renderer control and legacy office link.
- [x] Connect the eight tabs, accessible modals, and task and agent actions to existing Hub records and revisioned mutations.
- [x] Verify the scene, HUD, and keyboard controls at the requested widths. Record fixture evidence and keep live host gates open.

## Verification

- All 47 focused scene, route, triage, projection, and component tests passed. Both TypeScript checks passed.
- A disposable Chrome fixture mounted the full renderer and HUD with synthetic journal records. It drew the first WebGL frame, paused and resumed drawing on visibility changes, and verified all eight tabs at 1440, 1024, 768, 390, and 320 px without horizontal page overflow.
- Chrome verified roving tab focus, `H` collapse and restore, `?` dialog focus and Escape return, the dungeon map, the locked Chamber and explicit visual unlock, and a revisioned keyboard reorder. Switching to Phaser preserved the task tab and filter and released the Three.js context. The replica used only local resource responses, including the Fontsource files.
- The checked control text pairs measured 8.83 to 11.54 contrast. The checked focus ring pairs measured 7.15 to 10.22. These are targeted interaction and contrast checks.
- The Chamber unlock is a session-scoped visual action after a fresh owner-authorized read. The existing vault and execution boundaries remain in force. The attendance/occupancy chart still requires observations. Simulated scene movement and prop dialogue are labeled in the HUD.
- Live Windows ConPTY Codex spawning, Secretary daemon IPC, direct Obsidian sync, Outlook batch writes, and Discord.js token delivery remain open. Production build and release verification are Slice 5 work.
