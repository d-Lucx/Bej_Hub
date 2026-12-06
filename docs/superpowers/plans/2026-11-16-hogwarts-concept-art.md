# Illustrated Great Hall

Continuation authorized by the owner's art-style question and “continue.” Keep Phaser and the existing profile/keyboard controls. Replace only the procedural scene with the existing generated 1536×1024 concept as an unchanged local backdrop. Align character hotspots to that illustration and use subtle light overlays. Do not imply this is a layered sprite sheet or running agent animation.

- [x] Copy the existing concept to a public non-private art asset; no image modification or new generation.
- [x] Replace scene drawing, align three pointer zones, retain keyboard/profile selection and selection indicators.
- [x] Respect pause/reduced motion, page visibility and offscreen rendering; show fallback on asset failure.
- [x] Browser check McGonagall hotspot, Hermione keyboard selection and pause control.
- [x] Final types/build/screenshots and fresh review.

Ruling: This is a reversible artwork replacement inside the already approved scene. Verify actual pointer/keyboard behavior in-browser instead of adding tests that mirror coordinate constants. Artwork is static, with lighting overlays only. No vault, service, project execution or Discord side effect.

Fresh review found deferred Phaser destruction can stall on a sleeping loop. Browser RED: toggle the focused motion control after scrolling the room offscreen; two canvas elements remain. Fix: destroy queues disposal then wakes an already-started loop; preboot visibility callbacks do not wake it. Browser GREEN: same sequence leaves exactly one canvas. Recheck requested. Both TypeScript configurations passed before the fix; the web type check passed again after it.
Final evidence: all 71 Hub tests pass; production build and types pass. Desktop 1440px and phone 390px reduced-motion screenshots captured. Fresh reviewer confirms the cleanup fix with no important remaining findings. Files remain local and uncommitted. No live agent, Secretary or Discord action was executed.
