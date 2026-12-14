# Connected Hogwarts floor plan

Owner approved the draft layout and first playable route on November 26, 2026. The plan places all 15 Bej Hub rooms in one walkable castle at `/hogwarts`. The layout combines familiar Hogwarts landmarks with routes designed for the office. [Room directory](../src/hogwarts/castle-rooms.ts) · [Interface brief](../../docs/BEJ_HOGWARTS_OFFICE_MASTER_PROMPT.md#future-connected-castle-diegetic-animations-and-hud)

## Floor layout

| Level | Rooms and landmarks | Main route |
| --- | --- | --- |
| Ground and entrance | Great Hall (`great-hall`), Trophy Room (`trophy-room`) | Enter the hall from the entrance court. A side gallery reaches the Trophy Room. The central stair links the rest of the building. |
| Teaching floor | Library and Restricted Section (`library`), Transfiguration (`transfiguration`), Charms (`charms`), Defense Against the Dark Arts (`dada`) | A teaching corridor forms a loop from the central landing through the Library and classrooms. The Restricted Section has a marked threshold inside the Library. |
| Upper landing | Hospital Wing (`hospital-wing`), Chamber entrance landmark | The Hospital Wing sits off a quieter upper corridor. A washroom alcove marks the sealed route to the Chamber below. |
| Upper gallery and towers | Room of Requirement (`room-of-requirement`), Headmaster’s Office (`headmasters-office`), Gryffindor (`gryffindor`), Ravenclaw (`ravenclaw`) | The central stair reaches the seventh-floor gallery. Three distinct tower branches lead to the staff office and house rooms. The Room of Requirement opens from the gallery when available. |
| Kitchens and dungeons | Hufflepuff (`hufflepuff`), Potions (`potions`), Slytherin (`slytherin`) | Kitchens sit below the Great Hall, with Hufflepuff off the kitchen passage. A lower stair continues to Potions and Slytherin. |
| Below the castle | Chamber of Secrets (`chamber-of-secrets`) | The map labels the sealed entrance and the chamber below. The ordinary movement route ends at the threshold. |

Hufflepuff’s kitchen adjacency, the dungeon placement of Potions and Slytherin, the two house towers, the upper Room of Requirement, and the washroom entrance to the Chamber follow official location references. The other room assignments, corridor shapes, and travel paths are Bej Hub design choices. [Hogwarts kitchens](https://www.harrypotter.com/fact-file/locations/hogwarts-kitchens) · [Dungeons](https://www.harrypotter.com/fact-file/locations/the-dungeons) · [House common rooms](https://www.harrypotter.com/features/everything-we-know-about-the-hogwarts-common-rooms) · [Room of Requirement](https://www.harrypotter.com/fact-file/locations/the-room-of-requirement) · [Moaning Myrtle’s bathroom](https://www.harrypotter.com/fact-file/locations/moaning-myrtles-bathroom)

```mermaid
flowchart TB
  accTitle: Bej Hub connected castle route map
  accDescr: An entrance hub connects teaching rooms, the upper landing and towers, and the kitchens and dungeons. The Chamber route ends at a sealed threshold.
  entry["Entrance court"] --- hall["Great Hall"]
  hall --- trophy["Trophy Room"]
  hall --- stair["Central stair"]
  stair --- teach["Teaching loop"]
  teach --- library["Library and Restricted Section"]
  teach --- transfiguration["Transfiguration"]
  teach --- charms["Charms"]
  teach --- dada["Defense Against the Dark Arts"]
  stair --- upper["Upper landing"]
  upper --- hospital["Hospital Wing"]
  upper --- alcove["Washroom alcove"]
  alcove -. sealed threshold .-> chamber["Chamber of Secrets"]
  upper --- gallery["Seventh-floor gallery"]
  gallery --- requirement["Room of Requirement"]
  gallery --- headmaster["Headmaster's Office"]
  gallery --- gryffindor["Gryffindor Tower"]
  gallery --- ravenclaw["Ravenclaw Tower"]
  stair --- kitchen["Kitchens below the Great Hall"]
  kitchen --- hufflepuff["Hufflepuff Common Room"]
  kitchen --- dungeon["Dungeon landing"]
  dungeon --- potions["Potions"]
  dungeon --- slytherin["Slytherin Common Room"]
```

## First playable route

Prototype a round trip between the Great Hall and the Library. The player follows the central stair and teaching corridor, meets a wizard at the landing, and selects a Library shelf to open the Memory panel. The panel retracts to the same room and camera position. The HUD also offers a direct Library jump and a keyboard-accessible return to the Great Hall. This route tests one floor change, one character encounter, one prop interaction, and one usable work panel.

The revised interface brief also requires one state-driven handoff before floor expansion. The prototype now plays a labeled sample handoff. Owner verification with real control events remains open.

Represent each roster character in the world. Start by using three existing visual characters on the prototype route, then confirm spawn points, walking routes, and available interactions for the full roster. Ambient animations and scripted conversations use presentation state. Task records, roles, memory, and engine state appear only for characters linked to configured background employees.

Review the room groupings, the teaching loop, and the Great Hall to Library route before tile placement. The prototype should show readable floor changes, a retractable HUD, and direct access without walking. Restricted entrances should remain visible on the map and enforce existing access controls.

## Walkthrough implementation

The Great Hall’s **Explore the castle** link opens `/hogwarts?castle=walk`. The Phaser scene draws the two rooms, central stair, teaching landing and four visual characters. Pointer movement follows connected tiles. The map accepts arrow keys and Enter, and the movement buttons offer a touch and keyboard alternative. McGonagall’s greeting uses local presentation state. Selecting the shelf opens a Memory panel with links to the existing scoped Library search and vault layout. Escape closes the panel and returns focus to the shelf control on the same tile.

The route model uses only presentation state. The prototype HUD links to existing private workspaces, which continue to enforce their usual owner checks. Search inside the HUD, room expansion, and broader roster movement remain separate implementation increments.

### Sample handoff and art reference

**Preview sample handoff** plays two sample events. A recorded handoff sends a scroll from Hermione in the Library to Harry in the Great Hall along 12 authored waypoints. The separate receiving-work event and the scroll’s arrival are both required for the working badge. With reduced motion enabled, the HUD announces the final state and shows the badge immediately. The preview works with the control service disconnected and only changes browser display state.

The [approved Great Hall concept](superpowers/specs/assets/hogwarts-great-hall-concept-v1.png) guides the original Phaser art. This pass brings in the concept’s warm stone, wine-red runner with brass edging, deep blue pointed windows, and amber candlelight at the prototype’s existing isometric scale. Final room art and full-roster sprites remain open.

### Verified owner handoff

The owner approved the prototype’s visual direction. The walkthrough at `/hogwarts?mode=live&castle=walk` checks the latest verified Research-to-Development receipt through a local owner-only route. The first successful read shows saved delivery without animating it. **Replay recorded handoff** plays the receipt on demand. A newer receipt observed while connected plays automatically. Pausing motion skips animation and keeps the HUD and badges readable.

The Working cue requires a current Development run with a start after the receipt, the matching runtime agent IDs, and a historical approval bound to the exact sealed Research review. The route returns only the handoff and current work revisions. A work badge clears when the run leaves the running state or verification becomes unavailable.

### Staged prototype verification

Build `qjhR7CMWyfZJBMNN3M0iB` is staged in `tmp/castle-walk-stage`. The compiled Hogwarts page SHA-256 is `77df030ebc6b5624c2adb30a44d44073e6a74cf42b77225d757b97d1b880a8e5`. All 13 focused tests, both TypeScript checks, and the production build passed.

Chrome on the isolated Windows host preview verified the office entry link, rendered Phaser canvas, walking to McGonagall, the greeting, the shelf pointer interaction, Escape with focus recovery, and keyboard jump and return. At 390 px, the canvas and Memory panel opened without horizontal overflow. The first Chrome pass found poor header contrast. The final build verified the corrected dark header. The live build remains `_0eRPlNMMh-FFHNRuTw-R`. Owner visual acceptance and promotion remain open.

The sample handoff and concept-reference pass is staged as `gOTSg5V9Q28b_uNhZhY-q` in `tmp/castle-handoff-concept-stage`. Five focused tests, both TypeScript checks, and the production build passed. Windows Chrome verified keyboard activation, the scroll in flight, the working badge after arrival, replay, and McGonagall’s encounter. With a 390 px browser viewport override, the document fit its available width and Escape returned focus from the Memory panel to the shelf button. Browser verification with reduced motion enabled remains open.

The owner handoff build `biuG06RRjW6igDZrJkY07` is staged in `tmp/castle-verified-stage`. Fourteen focused tests, both TypeScript checks, and the production build passed. Chrome verified that **Pause motion** skips movement and keeps the final sample status visible. The route returned 403 on the preview port, 401 for an anonymous local-host request, and 405 for POST. The denied GETs used `private, no-store`. A terminal read against the saved records returned receipt 439 with no working revision. The ledger stayed idle at 440. A signed-in Chrome check still requires the staged build on the approved Hub port. The Working cue for a real run remains unverified because no matching Development run is active.

### Approved local promotion

The owner approved build `biuG06RRjW6igDZrJkY07`, now live on `127.0.0.1:3000` (Hub PID `16476`). Build `_0eRPlNMMh-FFHNRuTw-R` is retained at `tmp/castle-verified-release-rollback`. Seven page requests returned 200. The Castle Handoff, Projects, Operator, and Heartbeat APIs returned 401 with `private, no-store` for anonymous requests. Secretary PID `18960` and Discord reader PID `15960` stayed running. The read-only ledger check confirmed idle revision 440 and acknowledged receipt 439.

Live Chrome showed the owner connection prompt and withheld the replay control. After the owner signed in, **Replay recorded handoff** showed the in-transit status and returned to verified delivery with the Working badge hidden. Verification during an actual matching Development run remains open.

### Room search HUD

**Find a room** opens a collapsible search panel for the Great Hall, Central Stair, Teaching Landing, and Library. Search finds room names and landmarks such as the Memory shelf. Escape returns focus to **Find a room** and keeps the current location and search query. Jumping from a result moves directly to its waypoint and retracts the panel. Add `&room=hall`, `&room=stair`, `&room=landing`, or `&room=library` to a walkthrough link to choose its starting point. Unsupported destinations fall back to the Great Hall.

The room HUD is staged as build `vd_I9BckeRC7xOXV_EA-D` in `tmp/castle-room-hud-stage`. Fifteen focused tests, both TypeScript checks, and the isolated production build passed. After promotion, regenerating the live build's route types from a clean types directory resolved stale relative imports from staging. Chrome verified keyboard search, retained query and position on Escape, focus recovery, direct jumps, the unsupported-room fallback, and a narrow layout without horizontal overflow at a 390 px viewport override. The live Hub still serves the approved handoff build.

The owner subsequently approved and promoted the room HUD. Build `vd_I9BckeRC7xOXV_EA-D` now serves port 3000 from Hub PID `23540`, with build `biuG06RRjW6igDZrJkY07` retained at `tmp/castle-room-hud-release-rollback`. Five page requests returned 200 and three anonymous APIs returned 401 with `private, no-store`. Secretary PID `18960` and Discord reader PID `15960` kept running. Signed-in Chrome opened the Library deep link, jumped to the Central stair from search, and replayed the saved handoff.

### Trophy Room and side gallery

The first expansion adds a ground-floor walk from the Great Hall through the side gallery to a glass trophy case. This follows the approved Bej Hub layout. The case uses original pixel art in the concept palette, informed by the lore descriptions of display cases and metal awards. [Trophy Room reference](https://harrypotter.fandom.com/wiki/Trophy_Room)

Search can walk to the room via connected tiles or jump to the case. The `&room=trophy-room` deep link starts there. Inspecting the case opens a retractable panel with a link to the existing owner-protected delivery history. Escape closes the panel and returns focus to **Inspect trophy case** at the same tile.

Build `o5ldgvddmOUaa8Ep-3kwj` is staged in `tmp/castle-trophy-final-stage`. Sixteen focused tests, core and web TypeScript checks, and the isolated build passed. Chrome verified the corrected tile colors, visibility of the player beside the case, case pointer interaction, Escape focus return, the Trophy Room deep link, walking from search, and the narrow search layout. The build is ready for owner visual review and promotion.

The approved Trophy Room build now serves port 3000 from Hub PID `10312`. The prior build `vd_I9BckeRC7xOXV_EA-D` is retained at `tmp/castle-trophy-release-rollback`. The Trophy Room deep link returned HTTP 200 and the anonymous handoff API returned 401 with `private, no-store`. Signed-in Chrome opened the case panel, verified its delivery-history link, and returned keyboard focus to the case on Escape. The ledger remained idle at revision 440.

### Library Restricted Section threshold

A burgundy rope and brass posts mark the Restricted Section at the back edge of the walkable Library. The visual uses the Great Hall concept palette and the lore description of a roped-off entrance. [Restricted Section reference](https://harrypotter.fandom.com/wiki/Restricted_Section)

Room search and `&room=restricted-section` lead to the public side of the rope. Walking ends there. The gate panel points to the existing owner Library workspace for scoped note search and access policy.

Build `C-4JfOKPnVD0UwAQ0QtE1` is staged in `tmp/castle-restricted-stage`. Seventeen focused tests, both TypeScript checks, and the production build passed. Chrome verified the threshold deep link, search-and-walk route, blocked forward movement, direct rope click, keyboard inspection, owner workspace link, and Escape focus return. Promotion remains open.

The approved threshold build now serves port 3000. Rollback build `o5ldgvddmOUaa8Ep-3kwj` is retained at `tmp/castle-restricted-release-rollback`. The threshold deep link returned HTTP 200, and the anonymous handoff API returned 401 with private, no-store caching. Live Chrome verified the movement limit, owner Library link, and focus return.

### Connected-castle Three.js Library review

- [x] Owner approved the connected-castle Three.js Library treatment and prototype rig motion on build mmuOxlEyfdFXZQnuLtXH1. [Live Library](http://127.0.0.1:3000/hogwarts?room=library) · [Approved standalone Great Hall](HOGWARTS-GREAT-HALL-DESIGN-REVIEW.md#threejs-detail-pass) · [Approved connected Great Hall](HOGWARTS-GREAT-HALL-DESIGN-REVIEW.md#connected-castle-great-hall-review)

### December 12 Gemini HUD restoration

The castle opens on the Great Hall in a full-width viewport. The dark top bar, room card, character inspector, and three-row control dock follow the Gemini prototype. Narrow screens place the dock and cards below the shorter scene so controls and nameplates retain 44 px targets. The `H` key hides and restores all three panels. Handoff, laptop-offline, and availability simulations stay in the browser. The inspector's saved handoff still uses the existing owner-authenticated action. The room occupancy panel displays unknown intervals where no telemetry is available. [Gemini prototype](https://github.com/d-Lucx/Bej_Hub_Gemini)

| Paired hardware Chrome | 1440 px | 390 px |
| --- | --- | --- |
| Dark unified navigation, room card, inspector, dock, and `H` hide/restore | Pass | Pass |
| Horizontal page overflow and controls below 44 × 44 px | 0 / 0 | 0 / 0 |
| Initial reduced-motion pause | Pass | Pass |
| Cold-load CLS | 0.00162 | 0.00032 |
| Console errors, uncaught errors, failed requests | 0 / 0 / 0 | 0 / 0 / 0 |

The castle roster test verifies nine distinct Weasley labels, from `A. Weasley` through `Gi. Weasley` for Ginny and `G. Weasley` for George. Both browser widths showed only distinct initial-prefixed labels for the Weasleys visible in the Great Hall frame. Core TypeScript, isolated web TypeScript, and the production build passed. The staging session was revoked and port `3199` was released.

Live Hub PID `5968` serves build `eHBLDw-8uCZZpW4qtEci7` on port `3000`. The `tmp/hud-v2-release-rollback` archive contains the previous build `mmuOxlEyfdFXZQnuLtXH1`, with 417 files and matching `BUILD_ID` SHA-256 `c2d472db0e403e5494c56b235990a53492d937048b550b1e7071da55bdd9b83b`. All five Hogwarts pages and compiled JS/CSS returned HTTP `200`. Anonymous task evidence, Research launch, Operator, and heartbeat returned HTTP `401` with `Cache-Control: private, no-store`. Secretary PID `2440`, ledger `562` with `no_lock`, registry `40`, and the saved heartbeat and Discord reader lock metadata remained intact during promotion.

The public live Chrome rerun measured CLS `0` and zero console, page, or request errors at both widths. The focused castle, heartbeat, and office tests passed `19/19`. The broader run with LocalAppData scratch passed 544 of 546 tests. The Operator test that read production heartbeat state at repository root passed from a clean working directory. The Windows Development/QA recovered-retry fixture timed out at 180 seconds in both the broader run and its isolated rerun.

The approval covers the Library art, visible threshold, camera controls, and verified manual pause. Other rooms, connected-route acceptance, Restricted Section access enforcement, and final illustrated character frames remain open.

### Transfiguration Classroom

A branch from the Teaching Landing connects the Library route to a classroom with tall windows, rows of desks, and a demonstration desk. The wiki’s room description and image gallery provide references for the furnishings. Its description places Classroom 1B off the Middle Courtyard. Bej Hub places it on the Teaching Floor to follow the approved adapted layout. The scene uses original pixel art at the Great Hall concept scale. [Classroom 1B](https://harrypotter.fandom.com/wiki/Classroom_1B) · [Classroom image gallery](https://harrypotter.fandom.com/wiki/Category:Images_of_Classroom_1B)

Room search supports walking and jumping to the desk. The `&room=transfiguration` deep link opens at the desk. Inspection opens a retractable panel with a link to the existing Castle Rooms index.

Build `D8ol3LXXSdsBj7FszRb25` is staged in `tmp/castle-transfiguration-stage`. Eighteen focused tests, both TypeScript checks, and the production build passed. Chrome verified the deep link, the connected walk from Library search, desk inspection by pointer and keyboard, the room index link, and Escape focus return. Promotion remains open.

The approved Transfiguration build now serves port 3000 from Hub PID `1996`. The previous build `C-4JfOKPnVD0UwAQ0QtE1` is available at `tmp/castle-transfiguration-release-rollback`. The classroom deep link returned HTTP 200. The anonymous handoff API returned 401 with private, no-store caching. Live Chrome verified desk inspection, the Castle Rooms link, and keyboard focus return.

### Charms Classroom

An opening behind Transfiguration leads through a short passage into Charms. This fits the classrooms onto Bej Hub’s adapted Teaching Floor. The wiki places Classroom 2E on a third-floor corridor and describes rows of desks facing the teacher. The published film image shows an arrangement of wooden desks and a levitation lesson. These references informed the original desks, candlelit windows, and feather lectern. [Charms Classroom](https://harrypotter.fandom.com/wiki/Charms_Classroom) · [Film reference](https://www.harrypotter.com/features/which-hogwarts-subject-study-owl-level)

Search for **Charms**, **Classroom 2E**, or **feather** to walk or jump to the lectern. The `&room=charms` deep link opens at the lectern. Inspect it to open a retractable panel linked to agent skills and profiles in the Operator workspace.

Build `ayfUlg7PrGe4o30Dz7cfg` is staged in `tmp/castle-charms-stage`. Nineteen focused tests, both TypeScript checks, and the production build passed. Chrome verified the Charms deep link, the walk from the Library through the classroom passage, pointer and keyboard inspection, the Operator link, and Escape focus return. Promotion remains open.

The approved Charms build now serves port 3000 from Hub PID `14360`. Build `D8ol3LXXSdsBj7FszRb25` is retained at `tmp/castle-charms-release-rollback`. The Charms deep link returned HTTP 200 and the anonymous handoff API returned 401 with private, no-store caching. Live Chrome verified the feather lectern panel, agent profiles link, and Escape focus return.

### Defense Against the Dark Arts Classroom

Classroom 3C has an entrance from the Teaching Landing and a return passage into the Library. Together with the existing corridor, this creates a loop on the adapted Teaching Floor. The wiki places Classroom 3C off the third-floor Serpentine Corridor and describes a dragon skeleton. Quirrell’s published classroom image shows a skeletal display, stone arches, and close-set furnishings. The Bej Hub room uses these references for an original dragon-skull exhibit and candlelit stonework at the approved concept’s isometric scale. [Classroom 3C](https://harrypotter.fandom.com/wiki/Classroom_3C) · [Film reference](https://www.harrypotter.com/features/what-professor-quirrell-taught-harry-outside-the-classroom)

Search **Classroom 3C** or **dragon exhibit** to walk or jump to the exhibit. The `&room=dada` deep link starts there. The exhibit opens a retractable panel linking to the existing Castle Rooms directory.

Build `LmoFUOno5kTbSrF4m76Bt` is staged in `tmp/castle-defense-final-stage`. Twenty focused tests, core and web TypeScript checks, and the production build passed. The first visual review found that the classroom floor overlapped the Great Hall projection. The staged build separates the floors. Chrome verified the deep link, the walk into the Library via the new return passage, room search, pointer and keyboard exhibit inspection, the rooms link, and Escape focus return. Promotion remains open.

The approved Classroom 3C build is live on port 3000 from Hub PID `1668`. The previous Charms build is retained at `tmp/castle-defense-release-rollback`. The classroom returned HTTP 200 and the anonymous handoff API returned 401 with private, no-store caching. Live Chrome verified the exhibit, Escape focus return, and the Library passage.

### Hospital Wing and upper stairs

The Central Stair continues from the Teaching Landing to the Upper Landing and Hospital Wing. The floor plan uses the ward’s white linens and teal screens as visual references and retains Bej Hub’s upper-floor placement. The original pixel art uses pale beds, a recovery desk and the concept’s candlelit stone palette. [Hospital Wing description and image gallery](https://harrypotter.fandom.com/wiki/Hospital_Wing)

Search **Hospital Wing**, **infirmary**, or **recovery desk** to walk or jump to the ward. The `&room=hospital-wing` deep link starts at the desk. The recovery panel links to the existing owner-protected diagnostics workspace. Adjacent map tiles on different floors cannot be used as shortcuts across the stair railing.

Build `i7EuZXlrIkQwlleGnstz9` is staged in `tmp/castle-hospital-stage`. Twenty-one focused tests, both TypeScript checks, and the production build passed. Chrome verified the upper-floor deep link, stair travel in both directions, the blocked railing edge, search for the ward, pointer and keyboard desk inspection, the diagnostics link, and Escape focus return. Promotion remains open.

The approved Hospital Wing build is live on port 3000 from Hub PID `4056`. The prior Classroom 3C build is retained at `tmp/castle-hospital-release-rollback`. The ward returned HTTP 200 and the anonymous handoff API returned 401 with private, no-store caching. Live Chrome verified the recovery desk, diagnostics link, Escape focus return, and descent to the Teaching Landing.

### Sealed Chamber entrance

The washroom alcove branches from the Upper Landing near the Hospital Wing. The stone basin marks the sealed route to the Chamber below. Search **Chamber of Secrets**, **washroom**, or **basin** to walk or jump to the threshold. The `&room=chamber-entrance` deep link also starts there. Inspecting the basin opens an informational panel. The map has no walkable Chamber interior. [Bathroom location](https://www.harrypotter.com/fact-file/locations/moaning-myrtles-bathroom) · [Film reference](https://www.harrypotter.com/features/the-moaning-myrtle-wordsearch)

Build `hZz3feezwGVL2ZekexEkV` is staged in `tmp/castle-chamber-stage`. Twenty-two focused tests, both TypeScript checks, and the production build passed. Chrome verified the deep link, the walk from the Teaching Landing through room search, the sealed movement edge, pointer and keyboard inspection, and Escape focus return. Promotion remains open.

The approved Chamber entrance build now serves port 3000 from Hub PID `21440`. The prior Hospital Wing build is retained at `tmp/castle-chamber-release-rollback`. The deep link returned HTTP 200 and the anonymous handoff API returned 401 with private, no-store caching. Live Chrome verified the sealed edge and basin panel.

### Seventh-floor gallery and Room of Requirement

A stair beyond the Upper Landing approaches the seventh-floor gallery beside the ward. The Room of Requirement threshold uses an original stone arch and tapestry. Its panel links to the existing Operator workspace for temporary teams. The door opens that panel, and the walkable route stays on the gallery side. The lore places the entrance across from the Barnabas tapestry. [Room of Requirement](https://www.harrypotter.com/fact-file/locations/the-room-of-requirement) · [Tapestry reference image](https://www.pushsquare.com/guides/hogwarts-legacy-all-field-guide-pages-locations)

The spacing audit found four shared tile identifiers between the original washroom alcove and the Great Hall. The staged layout moves the alcove to dedicated tiles off the Upper Landing and makes its side walls block travel. The projection test uses the same tile geometry as Phaser, rejects overlapping floor diamonds between rooms, and checks blocked edges in both directions where rooms on different floors meet. It allows stairs to project into the adjacent landing for continuity.

Build `kz3Ea2M2xJzTaEQQAqoaM` is staged in `tmp/castle-gallery-stage`. All 24 focused tests, both TypeScript checks, and the production build passed. Chrome confirmed that the gallery fits within the scene and verified the round trip from the Teaching Landing, the tapestry search, the door panel and temporary teams link, Escape focus return, and the relocated washroom’s blocked walls. Promotion remains open.

The approved gallery build now serves port 3000 from Hub PID `18812`. The prior Chamber build remains at `tmp/castle-gallery-release-rollback`. Both deep links returned 200, and the anonymous handoff API returned 401 with private, no-store caching. Live Chrome verified the temporary teams link, the walk to the relocated basin, and the blocked washroom walls.

### Headmaster’s Office threshold

A separate tower stair rises from the seventh-floor gallery to the gargoyle threshold. The original stone prop takes its placement cue from the guarded stairwell. Search for **gargoyle** or use `&room=headmasters-office` to reach the threshold. The panel links to the existing owner workspace. The route stops at the tower boundary. [Griffin Stairwell](https://harrypotter.fandom.com/wiki/Griffin_Stairwell) · [Stairwell image](https://www.neoseeker.com/hogwarts-legacy/walkthrough/Niamh_Fitzgeralds_Trial)

Build `RRxxEIPoKlpuLb8OcCoMR` is staged in `tmp/castle-headmaster-stage`. Twenty-five focused tests, both TypeScript checks, and the production build passed. Chrome verified the tower projection, gallery round trip, deep link, pointer and keyboard inspection, owner workspace link, and Escape focus return. Promotion remains open.

The approved Headmaster’s Office build now serves port 3000 from Hub PID `2052`. Build `kz3Ea2M2xJzTaEQQAqoaM` remains at `tmp/castle-headmaster-release-rollback`. The tower returned HTTP 200 and anonymous handoff returned 401 with private, no-store caching. Live Chrome verified the gargoyle panel, owner workspace link, and Escape focus return.

### Gryffindor and Ravenclaw towers

The seventh-floor gallery has separate stairs for Gryffindor and Ravenclaw. The original portrait and bronze eagle knocker mark their interaction points. Gryffindor links to agent profiles and Ravenclaw links to the Research workspace. The tower walls and stair rails block direct movement between adjacent branches. The existing castle projection test checks the new floors for overlap. [Common room references](https://www.harrypotter.com/features/everything-we-know-about-the-hogwarts-common-rooms)

The spacing review also found that the Hospital Wing and washroom shared a visible platform edge. The ward footprint now leaves a full tile of clearance between the rooms. Reach the basin through its own Upper Landing entrance. A separate route around the ward reaches the seventh-floor stairs. The geometry and movement tests cover the clearance and both routes.

Build `3wwziQiesRKmgqP2MKc3x` is staged in `tmp/castle-towers-clearance-stage`. All 27 focused tests, both TypeScript checks, and the production build passed. Chrome verified the visible gap, the blocked edge at the basin, the walk to the ward, both tower routes, the dividing wall in both directions, and the workspace links and focus return. Promotion remains open.

The approved towers and ward-clearance build now serves port 3000 from Hub PID `23196`. The previous Headmaster build remains in `tmp/castle-towers-release-rollback`. Gryffindor, Ravenclaw, and Chamber entrance links returned HTTP 200. Anonymous handoff returned 401 with private, no-store caching.

### Kitchens and Hufflepuff

Stairs from the Great Hall lead down to the Kitchens. The adjoining barrel passage reaches Hufflepuff. The Kitchens have an inspectable preparation table, and Hufflepuff’s barrels link to the daily plan. Both destinations are searchable and support direct links. The layout follows the references’ kitchen and common-room adjacency. [Kitchens](https://www.harrypotter.com/fact-file/locations/hogwarts-kitchens) · [Hufflepuff](https://www.harrypotter.com/fact-file/locations/the-hufflepuff-common-room)

The current footprints are provisional. During final design, move or resize rooms to fit their descriptions, furnishings, circulation, and relative scale. Recheck projected spacing, doors, stairs, movement boundaries, and interactions after each layout change.

Build `Xtot6kyAtn-yeH1FS7Fq2` is staged in `tmp/castle-kitchens-stage`. All 28 focused tests, both TypeScript checks, and the production build passed. Chrome verified the new lower floor, the round trip with the Great Hall, the barrel passage, both deep links and interaction panels, the daily plan link, and Escape focus return.

The approved Kitchens build now serves port 3000 from Hub PID `14020`. The previous towers build is retained at `tmp/castle-kitchens-release-rollback`. Both room deep links returned HTTP 200 and anonymous handoff returned 401 with private, no-store caching. Live Chrome verified the preparation table, barrel passage, and daily plan link.

### Dungeon landing, Potions, and Slytherin

A separate stair descends from the Kitchens to the dungeon landing. One branch enters Potions at a cauldron workbench, and the other enters Slytherin at a green-lit stone doorway. Both interaction panels point to existing Operator pages. The adapted route follows the references’ placement of both rooms in the dungeons. These footprints remain provisional for final design. [Hogwarts Dungeons](https://www.harrypotter.com/fact-file/locations/the-dungeons) · [Slytherin Common Room](https://www.harrypotter.com/fact-file/locations/the-slytherin-common-room)

The topology test walks from the Great Hall to a destination or marked threshold for each of the 15 registry rooms. The Chamber remains a sealed entrance. The spacing test checks unique tile IDs, distinct room floors, and blocked cross-floor edges.

Build `XX2-ognYG-UWbyRAmocvs` is staged in `tmp/castle-dungeons-stage`. All 30 focused tests, both TypeScript checks, and the production build passed. Chrome verified both deep links, the walk from Potions to Slytherin and back upstairs to the Kitchens, both keyboard panels, the Slytherin pointer target, and focus return. The castle fits on screen in overview, though the smallest props are hard to select at that scale. Final visual review and promotion remain open.

The approved dungeon build now serves port 3000 from Hub PID `18796`. Both deep links returned 200. The anonymous handoff endpoint returned 401 with private, no-store caching. The prior Kitchens build is retained in `tmp/castle-dungeons-release-rollback`.

### Teaching-floor spacing correction

The Library moves farther along the teaching corridor, and Classroom 3C moves outward along its own passage. A longer return passage preserves the route between Classroom 3C and the Library. The Library shelf, Restricted Section rope, and scroll handoff waypoints move with the room. A regression test checks at least one full projected tile of clearance from both relocated floors to the Great Hall and Transfiguration.

Build `LcRv9mQaXwOd821P0Y1GO` is staged in `tmp/castle-teaching-final-stage`. All 26 focused castle tests and the production build with TypeScript passed. Chrome verified the visual gaps, the Classroom 3C return passage, the Memory shelf, and completion of the sample handoff. A timeout clears the in-transit cue if the canvas misses its completion callback. Promotion remains open.

The owner-approved build `LcRv9mQaXwOd821P0Y1GO` now serves port 3000. The Library and Classroom 3C links returned 200. The anonymous handoff endpoint returned 401 with private, no-store caching. The preceding build is available in `tmp/castle-teaching-release-rollback`.

### Shorter teaching-floor routes

The follow-up moves both rooms closer to the Teaching Landing. The route to Classroom 3C’s exhibit takes seven steps and the route to the Library shelf takes eight, between Transfiguration’s five and Charms’ ten. Both rooms retain at least one full projected tile of clearance from the Great Hall and Transfiguration. The Library return passage, Restricted Section threshold, and scroll route follow the new footprints.

Build `cfTr3TaidvSFH0SfZc7KT` is staged in `tmp/castle-teaching-compact-stage` on port 3220. All 27 focused castle tests, the core TypeScript check, and the production build with web TypeScript passed. Chrome verified the visible room gaps, the walk from the dragon exhibit to the Library through the return passage, the shelf and Restricted Section panels, the return to the Teaching Landing, and sample handoff completion. Promotion awaits owner review of the new spacing.

Approved build `cfTr3TaidvSFH0SfZc7KT` is live on port 3000. The served build ID and compiled Hogwarts page hash matched staging. Classroom 3C and Library deep links returned 200, and anonymous handoff returned 401 with private, no-store caching. Rollback build `LcRv9mQaXwOd821P0Y1GO` is in `tmp/castle-teaching-compact-release-rollback`.

### Workspace navigation HUD

The Workspace button opens a navigation panel over the castle. Castle rooms opens the existing in-scene search, and the other six destinations lead to existing workspace pages or sections. Toggling the panel leaves the current tile and room selection in place. Escape closes the panel and restores focus to its button.

Build `q6Mz6042mmxoy99iOcFuC` is staged in `tmp/castle-workspace-hud-stage` on port 3221. All 27 focused castle tests, both TypeScript checks, and the production build passed. Chrome verified the desktop overlay, Escape and focus restoration from a link, unchanged room selection, search focus, the continuous walk to the Library, and the Tasks link to the daily plan. Final HUD acceptance still includes narrow-screen and assistive-technology review, plus in-scene workspace detail panels.

### Office page menu HUD

The corrected HUD shares the existing Office sidebar’s labels, glyphs, and page destinations. Castle & rooms links to the Office’s castle section. The prototype’s bottom shortcut strip and directional buttons are removed. Tile and prop taps, arrow keys, and Enter handle movement and interaction. Room search, handoff replay, and motion settings are available in the collapsed Castle options disclosure.

Build `uoaQIVevpfAse6LpDOU49` supersedes the prior staged HUD on port 3222. All 27 castle tests and the production build with web TypeScript passed. Desktop Chrome verified the collapsed default, all nine Office menu labels and destinations, the Projects link, Escape focus restoration, keyboard movement and exhibit interaction, and room search and jump. The build awaits promotion approval.

The owner approved `uoaQIVevpfAse6LpDOU49` for port 3000. Both Hogwarts pages returned 200, and anonymous handoff returned 401 with private, no-store caching. After restoring the listener, Chrome verified the installed Office menu and Escape dismissal. Rollback build `cfTr3TaidvSFH0SfZc7KT` is in `tmp/castle-office-menu-release-rollback`.

### Ambient character route sample

Ron walks a short loop in the Great Hall, Luna in Ravenclaw, and Cedric in Hufflepuff. Each loop follows adjacent, reachable castle tiles. The visual IDs and routes belong to the scene. The sample uses existing pixel sprite geometry and pauses when Pause motion or system reduced motion is active.

Build `3MWEmLeIKpWCLezLGT-S6` is staged on port 3223. All 28 castle tests, both TypeScript checks, and the production build passed. Desktop Chrome showed changing frames during movement, stable frames while paused, and changing frames after resuming. System reduced-motion and narrow-screen browser acceptance remain open. Owner review of this sample precedes roster expansion and promotion.

After owner approval, build `3MWEmLeIKpWCLezLGT-S6` went live on port 3000. Both Hogwarts pages returned 200, anonymous handoff returned 401 with private, no-store caching, and Chrome confirmed animation on the live canvas. Rollback build `uoaQIVevpfAse6LpDOU49` is in `tmp/castle-ambient-release-rollback`.

### Ambient room characters

The second visual roster increment puts Flitwick in Charms, Sprout in the Kitchens, Snape in Potions, Lupin in Classroom 3C, Pomfrey in the Hospital Wing, and Pince in the Library. Their closed loops stay within their assigned rooms. The prototype uses robe palettes and proportional scale within the existing wizard geometry. These six entries contain presentation data only.

Build `GqTHbXtGdwg3nPFp5ocFZ` is staged on port 3224. All 28 castle tests, both TypeScript checks, and the production build passed. Chrome verified the Charms deep link and keyboard lectern interaction, stable paused frames, and resumed animation. Promotion and visual review of the six placements remain open.

The owner-approved build `GqTHbXtGdwg3nPFp5ocFZ` is live on port 3000. The Office and Charms deep link returned 200. Anonymous handoff returned 401 with private, no-store caching. Rollback build `3MWEmLeIKpWCLezLGT-S6` is in `tmp/castle-roster-release-rollback`.

### Complete prototype visual roster

The scene includes all 30 entries listed in the master prompt. Four retain their existing stations, 25 have closed waypoint loops, and the Sorting Hat sits in the Great Hall. Dobby, Kreacher, Hedwig, and the Sorting Hat use distinct prototype silhouettes. Character placement and movement remain presentation data. Final artwork, employee bindings, and the additional state-driven cues remain open.

Build `wksnkdqi4l2_3caUmzxl8` is staged on port 3225. The roster comparison matched all 30 entries. All 28 castle tests, both TypeScript checks, and the production build passed. Chrome confirmed that the canvas animates and stays still with Pause motion selected. Placement, sprite readability, and promotion await owner review.

The approved build `wksnkdqi4l2_3caUmzxl8` is live on port 3000. The Office and castle returned 200, and the anonymous handoff endpoint returned 401 with private, no-store caching. Rollback build `GqTHbXtGdwg3nPFp5ocFZ` is in `tmp/castle-full-roster-release-rollback`.

### Visual characters and configured employees

Castle options includes a read-only Characters panel. It uses the character IDs shared with the scene. In live mode, a local owner can see which visual IDs exactly match saved employee records. An authorized empty result marks every entry visual only. Preview and unavailable status leave employee links unverified. The endpoint returns matching IDs only, and checks owner access before reading and again before responding. The handoff's runtime role IDs remain a distinct existing contract.

Build `wOSpySlwuBkJLdPMI3l3q` is staged on port 3226. All 30 focused tests passed, including saved-ID matching, owner authorization before the read, and revocation before release. Both TypeScript checks and the production build passed. The staged endpoint returned 401 for anonymous access under the production Host and 403 for a foreign origin, both private and no-store. Chrome verified all 30 preview entries and keyboard disclosure. Signed-in verification requires the approved port-3000 build because the owner session guard accepts only that port.

The owner-approved build `wOSpySlwuBkJLdPMI3l3q` is live on port 3000. The Office and live castle returned 200. The roster and handoff endpoints returned anonymous 401, and the roster rejected a foreign origin with 403. All three denials were private and no-store. Chrome verified that the unsigned Characters panel shows all 30 visual entries and zero employee labels, with a prompt to connect. Rollback build `wksnkdqi4l2_3caUmzxl8` is retained in `tmp/castle-employee-links-release-rollback`. The configured and visual-only labels still require a signed-in owner check.

Signed-in Chrome confirmed 30 characters on port 3000, with five configured employee labels and 25 visual-only labels.

### Receiving workstation cue

Harry’s desk in the Great Hall lights up and illuminates the parchment while the handoff presentation reports receiving work. The lamp and badge use the same state and go dark together. A delivered receipt alone leaves the desk unlit. Preview uses a Sample Working badge. The lights stay static in reduced motion.

Build `OzCU6oukgjnIEMx-yWKJV` is staged on port 3227. All 30 castle tests, TypeScript checks, and the production build passed. Chrome verified the lamp and labeled badge after sample arrival and the sample status with Pause motion selected. The live work cue still requires a matching Development run. Promotion awaits approval.

The approved build `OzCU6oukgjnIEMx-yWKJV` is live on port 3000. Both pages returned 200 and both private castle endpoints returned unsigned 401 with private, no-store caching. Chrome confirmed sample handoff completion on the live build. The previous build `wOSpySlwuBkJLdPMI3l3q` is retained in `tmp/castle-working-desk-release-rollback`.

### Individual final room design review

The Great Hall is the first room prepared for individual review. The concept and route notes are ready for approval before changing the footprint. [Great Hall design review](HOGWARTS-GREAT-HALL-DESIGN-REVIEW.md)
