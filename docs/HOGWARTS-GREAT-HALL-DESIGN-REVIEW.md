# Great Hall design review

**Room:** Great Hall · **Status:** Design v1 approved November 27, 2026

![Adapted Great Hall with four house tables, a central carpet, a raised staff table, and side exits](superpowers/specs/assets/hogwarts-great-hall-room-review-v1.png)

The Great Hall is the castle’s main arrival and gathering room. The proposed scene keeps the approved concept’s dark stone, blue night sky, amber candlelight, and red carpet. Four short house tables form two banks around the center aisle so people can cross between them. A raised staff table anchors the back wall. Harry’s receiving desk sits beside the dais, outside the main route.

## Doors and circulation

| Opening | Proposed route |
| --- | --- |
| Front arch | Enter from the Entrance Hall and follow the red runner to the staff dais. |
| Left arch in the concept | Follow the side aisle to the Trophy Room gallery. |
| Right staircase | Reach the central stair and the teaching corridors. |
| Lower arch near the entrance | Descend to the Kitchens, with onward routes to Hufflepuff and the dungeons. |

The entry, center runner, side aisles, and crossover gaps stay walkable. The front arch will use a cutaway or foreground fade in the playable view so it cannot hide an arrival marker or block a pointer target. The desk, benches, and dais get blocking and interaction boundaries after the layout is approved. The existing player spawn, room deep link, and handoff route will be rechecked against the revised layout.

## References and adaptation

- The approved Bej Hub concept supplies the stonework, warm lighting, and furniture style. The new image explores a larger gathering-room arrangement ahead of sizing. [Approved concept](superpowers/specs/assets/hogwarts-great-hall-concept-v1.png)
- The official location reference places the Hall beside the Entrance Hall and describes its enchanted sky and floating candles. The Kitchens reference places the Kitchens beneath the Hall and describes the corresponding long tables. [Official Great Hall](https://www.harrypotter.com/fact-file/locations/the-great-hall) · [Official Kitchens](https://www.harrypotter.com/fact-file/locations/hogwarts-kitchens)
- Direct reads of the Fandom Great Hall and Entrance Hall pages were blocked during this review. Image search surfaced film depictions with long benches and a raised staff table. The Bej Hub proposal uses shorter tables, side passages, and a work desk to fit its own circulation. [Fandom Great Hall](https://harrypotter.fandom.com/wiki/Great_Hall) · [Fandom Entrance Hall](https://harrypotter.fandom.com/wiki/Entrance_Hall)

## Owner decision

Review the house-table arrangement, the central aisle and exits, the staff dais and side desk, and the lighting. Approval applies to this room design. After approval, set the Great Hall footprint and adjust connecting routes to fit it.

## Playable footprint

The adapted floor uses 38 floor tiles, up from 30. Four house tables and the dais occupy five tiles. The arrival point sits at the new cutaway threshold, and the main carpet stays open. The original Trophy gallery, teaching stair, and Kitchens stair remain the three connections into the castle. New perimeter tiles preserve gallery walls and the stair railing. The Phaser staging pass uses original drawn furniture and threshold markers. The approved illustration guides the final detail, lighting, and wall art.

Build `vi52-SaQi3AjHpD-py_eJ` is staged on port 3228. All 31 castle tests, both TypeScript checks, and the production build passed. All 33 unobstructed Hall tiles are reachable from the entrance. Chrome verified the Hall deep link, walks to the Trophy Room, Kitchens, and Library, and sample handoff completion. Promotion awaits approval.

## Playable art preview

The Great Hall routes and furnishings used simplified artwork during layout verification. The room-scale preview tests the final art direction in Phaser with a character-free Great Hall illustration, a separate transparent four-frame visitor sprite, a ground shadow, and animated candle glows. Click the center aisle or focus the scene and move with Up and Down. Pause motion or system reduced motion holds a static frame and moves directly to the selected destination.

This art review features one visitor and the center aisle. Integration with the full room graph, door transitions, foreground occlusion, and the full character animation sets follow approval of the rendered quality. The image plate contains room art and the separate sprite sheet contains the character.

Build `PWni2cxa1UiPB4EGkdCeR` is staged on port 3229 at `/hogwarts?castle=hall-art`. The 31 castle tests and production build passed. Chrome checked rendered art, aisle clicks and keyboard movement, movement with Pause motion selected, and the contrast of the revised header. The preview awaits art review.

## Three.js preview

The owner chose Three.js for the castle. Build `VugALf98_9H2lwZ4BGXOy` is staged on port 3230 at `/hogwarts?castle=hall-3d`. It models the approved Hall arrangement with four furnished tables, a staff dais, pointed windows, a central aisle, and warm lighting. The camera orbits and zooms. The prototype figure walks to authored aisle stops by pointer or keyboard. A link opens the Phaser art preview.

All 31 castle tests and the production build with TypeScript passed. Chrome verified rendering, aisle click and keyboard movement, camera orbit and reset, and stable paused frames. The materials and animated figure are prototype assets. Detailed environment work, Hermione’s character asset, and connected room transitions remain open.

### Three.js detail pass

- The four house tables, raised High Table, floating candles, and stars above the rear vault draw from the Hall’s descriptions. The tables remain in two banks around the open aisle, as approved for the Bej Hub adaptation. [Great Hall wiki](https://harrypotter.fandom.com/wiki/Great_Hall) · [Official Great Hall](https://www.harrypotter.com/fact-file/locations/the-great-hall)
- The original stone courses, framed blue lancet windows, brass chandeliers, banners, carpet borders, and open books follow the two approved images. Brass goblets and plates give the tables a feast setting. The side desk sits outside the aisle. [Art direction reference](superpowers/specs/assets/hogwarts-great-hall-concept-v1.png) · [Approved room concept](superpowers/specs/assets/hogwarts-great-hall-room-review-v1.png)
- Repeated static boxes share instanced draws by material and shadow settings. Wall batches stay with their parent walls so the camera cutaway still works. The original model and waypoint controls remain available while the detailed character asset and connected thresholds are developed.

Build `wpIsH6xPZvuUvS1U60XXj` is staged on port 3231. The production build and all 31 castle tests passed. Chrome verified the rendered art and keyboard arrival at both aisle stops, including movement with Pause motion selected. Desktop visual review awaits the owner.

- [x] Owner approved the room-scale Three.js Great Hall art direction and prototype motion on build mmuOxlEyfdFXZQnuLtXH1.

Build `haqZTXcAQxM9f1a6vCszn` on port 3232 adds a slight vertical hover to the 24 floating candles, with different base heights and timing. The wax and flame move together. Chrome verified animated frames, stable paused frames, and resumed motion on November 28, 2026. The production build and all 31 castle tests passed.

## Connected-castle Great Hall review

- [x] Owner approved the connected-castle Three.js Great Hall treatment and prototype rig motion on build mmuOxlEyfdFXZQnuLtXH1. [Live connected Great Hall](http://127.0.0.1:3000/hogwarts?room=great_hall)

Other rooms, connected-route acceptance, and final illustrated character frames remain open.
