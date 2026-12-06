# Attention desk project filter

Development in this Codex collaboration uses the completed native [research brief record](HOGWARTS-NATIVE-RESEARCH-COMPLETION.md). Before editing, all five working files matched the original sealed input manifest `42320ff6f8a969ecb56dd46115922a9ffa8a524b2099cc4c76fd945f7c5d3fb4`.

The new **Filter attention by project** selector defaults to **All projects**. It applies before the desk calculates its counts and before the category filter and pagination. Changing project keeps the current category and resets the list to 12 rows. A missing project shows an unavailable-project message and zero counts until the owner picks another scope. This follows the pilot acceptance criterion for stale projects.

The selector has its own local state. Opening a brief still sends the project and task IDs to the existing workspace editor. The change uses the existing project data and category rules.

The [exact patch](HOGWARTS-ATTENTION-PROJECT-FILTER.patch) has SHA-256 `6ee00869c2f18d3991838bad83dd8ff51e6ed8c193006283c79d687723aee6a6`. It changes the desk, its styling, the summary query, and the attention tests. The workspace editor is unchanged. Reverse apply verification passed against the working files.

Two focused tests reproduced the missing scoping before implementation. All 19 attention, coordination and task-work tests passed after implementation. Core and web TypeScript checks passed. An isolated production build passed and served the existing synthetic Hogwarts preview on loopback. The live Hub build was left in place.

The exact patch passed the exercised checks in a [separate Codex QA session](HOGWARTS-ATTENTION-PROJECT-FILTER-QA.md). Native Hub development and QA remain separate acceptance items.

On November 18, 2026, the owner authorized deployment to local Hub. The production build passed and Hub restarted on `127.0.0.1:3000`. Both Hogwarts pages returned HTTP 200, and the anonymous launch API returned HTTP 401 with private/no-store headers. Headless Chrome confirmed keyboard scoping, count changes, category retention, and exact brief focus on the installed build using synthetic records. The previous build is available at `tmp/attention-filter-rollback-20261118-183741`.
