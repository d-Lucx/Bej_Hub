# Focused attention check inventory

Prepared November 19, 2026 for `attention-focused-tests`. This inventory covers the installed Windows toolchain and supporting project files for the fixed attention test. The candidate supplies the reviewed test and attention implementation. The other three checks need separate supporting inventories.

| Input | Reviewed contents |
| --- | --- |
| Supporting files | Eight files, 65,209 bytes. Includes the package metadata, lockfile and six supporting source modules. |
| Toolchain | 881 files, 112,303,759 bytes. Includes the installed Node executable, tsx 4.23.15, esbuild 0.28.2, its Windows x64 native package, and Zod 4.6.7. |
| Inventory SHA-256 | `d008fb14a38e24557cd0afbb8afb57ac0ef5c1781b660178cac2f22c73a7c2d1` |

The [exact inventory](HOGWARTS-ATTENTION-CHECK-INVENTORY.json) lists every destination path, byte count and SHA-256. The inventory command resolved the four installed package roots under the repository's pnpm store and omitted nested package-manager command shims. It read the available bytes in place and generated identical inventory digests twice. The script's strict TypeScript check and nine existing registry and attention tests passed.

The reviewed effects for future private staging are to copy these exact bytes to the owner's private check bundle store and verify the flattened copies. The existing verifier requires independent files at publication. The installed pnpm hard links are inventory sources only. Rehash the installed files against this review before copying. Registration and check execution are separate steps. The focused tests above ran through the existing project test command. The proposed bundle has yet to be verified by the contained runner.

The owner approved publication on November 19, 2026. The publisher reproduced the approved inventory, copied independent files, and verified both published trees. A separate read verified both private manifests and confirmed removal of the incoming copy. The receipt is `data/diagnostics/attention-check-bundle-receipt.json`. Candidate-bound registration and contained execution are pending.
