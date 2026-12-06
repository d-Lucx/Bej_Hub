# Next.js security patch

Scope: remediate the phase-0 build advisory without changing Hogwarts behavior or starting live services.

- [x] Confirm the installed version and registry advisory. Next 16.4.2 is affected by GHSA-mfr8-8qww-v76h (`>=16.3.0 <=16.4.4`); Next's read-only security assessment recommends 16.4.6.
- [x] Upgrade Next to ^16.4.6 using the existing pnpm lockfile; inspect dependency changes. Only Next and matching env/SWC packages changed.
- [x] Verify installed-version security assessment, full tests, both TypeScript configurations and production build. Assessment unaffected; 96/96 tests; both type checks and first patched build exit 0 without security warning. See [verification](../../HOGWARTS-SECURITY-PATCH-VERIFICATION.md).
- [x] Review the change and update the shared checklist, changelog and verification evidence. Fresh independent scoped review found no critical or important issues; diff whitespace and evidence links also pass checks.

Ruling: reuse the authorized current checkout and preserve existing work. This dependency-only correction uses the existing regression suite rather than adding a test that merely repeats the package version. No live pairing, agent execution, publishing, vault access or Secretary restart is part of this patch.

Sources: [npm advisory registry](https://registry.npmjs.org/-/npm/v1/security/advisories/bulk), [upstream advisory](https://github.com/vercel/next.js/security/advisories/GHSA-mfr8-8qww-v76h), installed Next upgrade documentation and `getUpgradeAssessment`.
