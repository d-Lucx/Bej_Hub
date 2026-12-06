# Hogwarts Gemini Slice 3 Implementation Plan

**Goal**  Port the 30 Gemini portraits and seven D3 views behind existing Hogwarts client boundaries.

**Architecture**  Preserve the pinned SVG geometry and translate avatar wrappers into scoped CSS. Compute layouts with D3 and let React render SVG and native controls. Use existing project, roster, and telemetry projections as inputs.

- [x] Add render regressions for all portraits, mood badges, project-scoped graphs, status totals, and missing telemetry.
- [x] Install the requested packages and port the portrait gallery, charts, and scoped styles.
- [x] Attach the views to the existing Great Hall, Project Board, Castle Rooms, and Operator entry points. Display missing telemetry as unknown and label synthetic preview records.
- [x] Run component/render tests and both TypeScript checks. Update the checklist and stop before Slice 4.

## Verification

- All 32 focused component, projection, and existing Hogwarts regression tests passed.
- Core and web TypeScript checks passed.
- An isolated Chrome fixture at 390 and 1440 px verified keyboard roster selection, mood changes, operating-system reduced motion, manual pause, dependency selection, unknown telemetry, and page width.
- The Great Hall portrait gallery uses the 30 SVG illustrations from Gemini commit `03e21b6175c81adcd7f5083f4f6343af06d653a4`. Project analytics read the selected project journal projection and label synthetic previews. The Operator projects saved rest timestamps as simulated stamina. Castle Rooms uses saved-state Headmaster replies observed in the current session for keyword sentiment estimates. Occupancy remains unknown until there is a source of observations.
- Windows ConPTY Codex spawning, Secretary daemon IPC, direct Obsidian filesystem sync, Outlook batch writes, and Discord.js token delivery remain open.
