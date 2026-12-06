# Next.js security patch — November 16, 2026

The phase-0 build warning is remediated in the local dependency tree and lockfile. Next.js was upgraded from 16.4.2 to **16.4.6**; the manifest now requires `^16.4.6`. Only Next and its matching `@next/env`/platform SWC packages changed in the pnpm lockfile. React and other dependencies stayed at their locked versions.

The [upstream advisory GHSA-mfr8-8qww-v76h](https://github.com/vercel/next.js/security/advisories/GHSA-mfr8-8qww-v76h) concerns information disclosure across root params for a `use cache` function called through `unstable_cache()`. Its affected stable range is `>=16.3.0 <=16.4.4`, with 16.4.5 listed as patched. Next's registry-backed security assessment recommended 16.4.6. This upgrade removes the affected dependency; no application-exploit claim was needed to justify the patch.

## Fresh verification

| Check | Result | Local log |
| --- | --- | --- |
| Installed Next `getUpgradeAssessment(version, 'security')` | `affected: false`, `status: unaffected`, exit 0, registry reached | [Advisory assessment](../../docs/hogwarts-security-patch-advisory.log) |
| `node --import tsx --test tests/*.test.ts` | 96 passed, 0 failed/skipped, exit 0 | [Tests](../../docs/hogwarts-security-patch-tests.log) |
| `node node_modules/typescript/bin/tsc --noEmit` | Exit 0 | [Core types](../../docs/hogwarts-security-patch-types.log) |
| `node node_modules/typescript/bin/tsc --project tsconfig.web.json --noEmit` | Exit 0 | [Web types](../../docs/hogwarts-security-patch-web-types.log) |
| `node node_modules/next/dist/bin/next build --webpack` | Exit 0 on first patched build, Next 16.4.6; no security warning | [Build](../../docs/hogwarts-security-patch-build.log) |

Installation used `pnpm add next@^16.4.6 --ignore-scripts`, preserving pnpm as the package manager. No upgrade agent, security-check bypass or retry-receipt modification was used. The pre-upgrade assessment returned `affected: true`; the post-upgrade assessment above returned false. This is a check of the reported Next advisory, not an assertion that all dependencies or the whole application are vulnerability-free.

No running service was restarted or deployed. An already-running Hub process must be restarted through its normal lifecycle to load the patched framework. Secretary, Discord, vault permissions and live agent execution were untouched. Historical phase-0 evidence retains the earlier warning and retry result.

Fresh independent review found no critical or important issues within this dependency patch. Manifest, lockfile and installed Next/env/Windows SWC versions align at 16.4.6; evidence links and scoped diff whitespace checks pass. Review did not extend to unrelated pre-existing changes or live deployment behavior.
