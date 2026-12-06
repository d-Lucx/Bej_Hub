# Bej Hub quality and UI/UX report

**Tested:** October 23, 2026 · **Version:** 1.1.0 · **Source commit:** `24568e2`\
**Verdict:** A distinctive, capable private MVP whose workflow is stronger than its operational interface. Suitable for continued owner use on desktop, with improvements needed before claiming dependable mobile and accessible operation.

## Assessment

| Area | Assessment | Reason |
|---|---|---|
| Workflow quality | Good within tested scope | Mock submission, approval, clarification, rejection, persistence, and cancellation protections work. |
| Visual design | Strong | Cohesive warm palette, serif headlines, pixel office, agent colors, and restrained primary actions create a recognizable product. |
| Task usability | Mixed | Starting work is obvious; finding required review actions and understanding current state need improvement. |
| Accessibility | Needs work | Confirmed modal focus escape and insufficient contrast in sampled small text. Useful labels and keyboard agent controls already exist. |
| Responsive behavior | Poor in tested mobile viewport | At 390px width, the office expands the page to approximately 850–978px and hides controls horizontally. |
| Maintainability | Reasonable MVP foundation | Type checks, offline tests, build, separated state/queue/workflow modules. No existing browser test suite was found. Dense JSX/CSS and pervasive `any` make UI regressions harder to prevent. |

These are qualitative judgments, not a benchmark or a production certification.

## Scope and method

- Inspected the existing local office at `http://127.0.0.1:3000` without submitting missions there.
- Created an isolated source copy under `artifacts/qa-2026-10-23`, with separate synthetic mission/queue data. Its local host allowlist was adapted from port 3000 to 3100 solely to run alongside the existing office. Production source was not modified.
- Exercised the UI in the in-app Chromium browser at its default desktop size and a 390 × 844 mobile viewport, including a fresh narrow reload.
- Used the real queue, Studio, persistence, review routes, and MockProvider. A local messenger wrote synthetic deliveries to a file. A deterministic provider extension produced a clarification scenario; this validates the clarification UI/state flow, not Gemini's ability to detect contradictions.
- Ran the repository's offline suite, both TypeScript checks, a production build of the isolated copy, and additional route/queue checks.
- Reviewed source for error states, history limits, source visibility, and polling behavior. Findings explicitly distinguish observed behavior from source-based risks.

**Not validated live:** Google OAuth, deployed Render behavior, real Supabase policies/availability, Gemini output quality or quota availability, Discord transport and permissions, physical touch devices, Safari/Firefox, screen-reader behavior, load capacity, or Core Web Vitals. Integration behavior represented by stubs in the offline suite is not live-service verification. No AI quota was consumed or Discord messages sent by this assessment.

## Test results

| Check | Result | Evidence / limits |
|---|---|---|
| Existing offline suite | **39/39 passed** | Includes auth policy, queue races, duplicate approval protection, source handling, recovery, Discord-card logic, and motion paths. |
| Shared/bot TypeScript | **Passed** | `node node_modules/typescript/bin/tsc --noEmit` |
| Web TypeScript | **Passed** | `node node_modules/typescript/bin/tsc --project tsconfig.web.json --noEmit` |
| Production build | **Passed** | Isolated copy, `next build --webpack`; routes compiled and prerendering completed. |
| Empty mission form | **Passed** | Browser required-field validation prevents an empty submission. |
| UI submission → draft review → approval | **Passed, mock** | Mission reached `WAITING_APPROVAL`, then `COMPLETED`; exactly one draft written to local delivery sink. |
| UI clarification → resume → reject | **Passed, simulated conflict** | Clarification required text; resumed to approval; rejection reached `REJECTED`, with no second delivery. |
| Agent selection, pause/resume | **Passed** | Inspector follows selected agent; pause disables Preview motion; resume restores it. |
| Invalid API inputs | **Passed** | Missing source, whitespace prompt, and 2,001-character prompt return 400. Foreign Origin returns 403. |
| Enqueue/cancel/repeated cancel | **Passed** | Direct route invocation returned 202 / 200 / 409. |
| Queue visibility under history growth | **Failed** | One queued row existed, but returned queued count was zero after 20 newer terminal rows. |
| Mobile reflow | **Failed** | `innerWidth=390`; document width approximately 850px after resize and 978px after fresh reload. |
| Modal focus containment | **Failed** | Shift+Tab twice from prompt moved to background journal; Escape did not return focus to the opener. |
| Sample text contrast | **Failed for two samples** | Description 3.43:1; journal body 3.19:1. Primary button passes at 5.67:1. |

The first sandboxed test run had three temporary-file rename `EPERM` failures. An approved rerun outside the sandbox passed all 39 tests. The first sandboxed build also hit `EPERM` during prerender directory creation; its approved rerun passed. These are recorded as environment restrictions, not reproducible product defects. Development cold compilation and concurrent build activity affected startup times, so no production performance conclusion is drawn from those timings.

## Findings and recommended fixes

Priority means **P1: fix before broader/mobile reliance**, **P2: next usability/accessibility pass**, **P3: polish or scaling work**. No P0 issue was identified within this scope.

### F1 · P1 · Mobile office causes page-wide horizontal overflow

**Observed:** Resize the loaded studio to 390 × 844, or reload at that size. The room and inspector become wider than the viewport. Motion controls and parts of agent content move off-screen. Measured document widths were approximately 850px and 978px respectively. The journal beneath remains narrow, creating inconsistent page widths.

**Likely cause:** The mobile grid switches to `1fr` while its children retain intrinsic minimum sizing; Phaser's canvas has its own width. The room also changes to `overflow:visible`. This is a source-supported diagnosis, not a fix verified in this assessment.

**Fix:** Constrain grid tracks with `minmax(0,1fr)`, set appropriate `min-width:0`/maximum widths on room and inspector, and ensure the canvas scales with its actual container. Verify Phaser resize handling; do not simply hide overflow and leave controls unreachable.

**Retest:** Fresh loads and desktop→mobile→desktop resizing at 320, 390, 740, and 1050px; no document horizontal scrolling, and all agent/motion controls remain reachable. W3C's [reflow guidance](https://www.w3.org/WAI/WCAG22/Understanding/reflow.html) allows exceptions for genuinely two-dimensional content, but ordinary surrounding controls and text still need to reflow.

**Location:** `app/globals.css`, `app/office-canvas.tsx`.\
**Evidence:** [Fresh mobile load](../artifacts/qa-2026-10-23/mobile-fresh-load.jpg), [after desktop-to-mobile resize](../artifacts/qa-2026-10-23/mobile-overflow.jpg).

### F2 · P1 · Older waiting work disappears behind newer queue history

**Reproduced:** Create one older `QUEUED` entry and 20 newer `COMPLETED` entries. `listQueue()` contains one waiting request, but `readOffice().queued` contains zero. The API sorts all statuses newest-first and truncates to 20 before the client counts waiting work. QueuePanel then displays only eight rows, which can hide additional cancellable work even inside that response.

**Impact:** The dashboard can report “0 waiting” while work is still queued. Users cannot reliably find or cancel hidden work through the UI.

**Fix:** Return active work independently of terminal history, with a complete server-derived count. Show all actionable entries or paginate them explicitly. Put terminal activity in a collapsed history section.

**Retest:** Mix more than 20 terminal and pending rows. The waiting count matches storage, every waiting entry is accessible, and cancellation updates the count correctly.

**Location:** `src/office-state.ts:29`, `app/office-client.tsx`, `app/mission-controls.tsx`.\
**Evidence:** `artifacts/qa-2026-10-23/qa-evidence.json` records `actualQueued:1`, `returnedQueued:0`.

### F3 · P2 · Mission dialog allows keyboard focus behind the overlay

**Observed:** Open New mission. From the auto-focused prompt, press Shift+Tab to Close, then again. Focus reaches the background journal while the dialog stays open. Escape closes it but leaves focus in the background rather than returning to New mission.

**Fix:** Use a dialog implementation with focus containment, inert background content, reliable Escape behavior, and focus restoration. Preserve the existing accessible name and initial prompt focus. W3C's [modal dialog pattern](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/) describes these behaviors.

**Retest:** Repeated forward/backward tabbing stays within the dialog. Close/Escape returns to the exact opener, including “Give the team a mission” and retry entry points.

**Location:** `app/office-client.tsx` modal markup and Escape effect.

### F4 · P2 · Small, low-contrast supporting text is difficult to read

**Measured from declared solid colors:** Heading description `#858673` on `#f8f6ef` is **3.43:1** at 12px. Journal text `#90907e` on `#fffdf7` is **3.19:1** at 10px. Both fall below the **4.5:1** normal-text requirement described in [WCAG contrast guidance](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html). This is a sampled evaluation, not a full conformance audit.

**Fix:** Darken supporting text, introduce a small set of accessible text-color tokens, and increase task-relevant body and metadata sizes. Retain the warm palette; the primary button already achieves 5.67:1. Mobile room controls measured approximately 27px tall, so increase their target size and spacing as a usability improvement.

**Retest:** All normal task text meets 4.5:1; verify actual computed colors, zoom, disabled states, focus visibility, and touch operation.

**Location:** `app/globals.css`.

### F5 · P2 · Pending reviews are buried while the room says the office is quiet

**Observed:** While a mock draft awaited approval, the room caption still said “Office is quiet—assign a mission via Discord or New mission.” The overview showed “0 waiting,” which counts queued work rather than reviews. ReviewPanel appears after the room, inspector, journal, and overview. Only selecting the relevant agent reliably exposes the waiting state near the room.

**Fix:** Add a prominent “1 draft needs approval” / “1 question needs your answer” summary near the top, linked to the review card. Give pending review precedence in the caption. Distinguish queued, working, and awaiting-you counts. Preserve the room as a visual status layer.

**Retest:** A user can identify and reach any pending review from the first screen on desktop and mobile, regardless of selected agent.

**Location:** `app/office-client.tsx`, `app/review-panel.tsx`.

### F6 · P2 · Website failure can look like an endless initial connection

**Source-confirmed risk, not outage-injected:** If `/api/office` repeatedly fails before the first successful response, `office` stays null and the header continues to say “Connecting to office.” BotBanner is absent and the journal skeleton remains. Fetches have no explicit timeout. After a previous success, stale data remains visible but has no last-updated timestamp.

**Fix:** Model initial loading, unavailable, reconnecting, and stale states separately. Add bounded requests, a retry control, and last-success time. Disable or clearly contextualize actions when their prerequisites are unavailable.

**Retest:** Simulate first-load 503, a hanging request, disconnect after success, and recovery. The UI communicates each state and recovers without duplicate submissions.

**Location:** `app/office-client.tsx` polling effect and connection label.

### F7 · P2 · Web research cannot be selected through the mission form

**Source-confirmed limitation:** README describes Google Search when no source text is supplied. The office form marks sources required, and QueueInput always requires nonempty sources. Consequently web-submitted missions always take the supplied-source path, even if the bot is configured for Google Search.

**Fix:** If web research is intended in the office, add an explicit research-method choice and validate it against enabled bot capabilities. If the restriction is intentional, state “Supplied-reference missions” clearly in the form and explain where web research is available. Do not silently drop the evidence requirement.

**Retest:** Each offered mode has consistent UI/server validation and provenance labels; unsupported modes cannot be submitted.

**Location:** `app/office-client.tsx`, `src/queue-store.ts`, `src/providers.ts`.

### F8 · P2 · Approvers lack the research evidence beside the draft

**Source-confirmed:** The office projection removes the research brief and event payloads. Supplied reference text is available inside Mission details, but grounded research sources/URLs are not presented in the web review card. The generic guidance asks users to review references without providing that complete review surface there.

**Fix:** Expose a safe review projection containing the research summary, uncertainties, citation markers, and validated source links. Present evidence beside the draft. Add Copy draft and a clear path to request a revision if those fit the intended workflow.

**Retest:** A human can follow every citation and understand provenance entirely within the office before approving. Treat source links and content as untrusted input.

**Location:** `src/office-state.ts` summary projection, `app/review-panel.tsx`.

### F9 · P3 · Queue and status language expose implementation details

**Observed:** Completed and rejected rows remain in Mission queue, including entries such as `approve: <UUID>` and `clarify: <UUID>`. Statuses render as `waiting_approval`. A “Review response queued” notice remains after the request has already resolved and is copied into the next mission dialog.

**Fix:** Default queue to actionable work. Use labels such as “Approval for Welcome post” and “Awaiting approval.” Scope notices to the action they describe and replace queued notices with terminal outcomes. Keep IDs in details or a copy-ID control.

**Retest:** Completion leaves no misleading queued notification; queue rows explain their purpose without opening source code or interpreting UUIDs.

**Location:** `app/mission-controls.tsx`, `app/office-client.tsx` shared notice and status rendering.

### F10 · P3 · Mission history stops at 20 with no route to older work

**Source-confirmed:** The API returns only the latest 20 missions. The client offers no search, filter, pagination, or export. Its count can therefore look like a total while reflecting only the returned window. The fixed-height journal also creates nested scrolling.

**Fix:** Label the window accurately, paginate history, and add status/text filters. Use a dedicated mission detail view for longer drafts, evidence, retry context, and review history.

**Retest:** With 50 missions, an older failed or completed mission remains discoverable without editing storage files.

**Location:** `src/office-state.ts`, `app/office-client.tsx`.

## Recommended implementation order

1. **Correctness first:** Fix F1 mobile containment and F2 queue visibility. Add small regression cases that reproduce the observed failures.
2. **Accessible task completion:** Fix F3 dialog behavior and F4 text contrast; promote pending reviews as in F5.
3. **Clear recovery and trustworthy review:** Implement F6 connection states and F8 evidence visibility; decide the intended office research modes in F7.
4. **Daily-use polish:** Clean up queue/status notifications, add navigable history, and simplify oversized/nested panels.
5. **Release validation:** Add focused browser coverage for submission→review→completion, clarification, failure/retry, offline recovery, mobile reflow, and keyboard-only use. Then verify real OAuth, Supabase, Discord, and Gemini in an explicitly configured test environment.

Keep the pixel-office identity, agent-color mapping, visible mock-mode disclosure, source provenance, saved human review, and duplicate-delivery safeguards. The highest-value change is to make required human actions and operational truth as clear as the visual personality.

## Local evidence

- [Desktop workflow screenshot](../artifacts/qa-2026-10-23/desktop-workflow.jpg)
- [Mobile overflow after resize](../artifacts/qa-2026-10-23/mobile-overflow.jpg)
- [Mobile overflow on fresh load](../artifacts/qa-2026-10-23/mobile-fresh-load.jpg)
- [Machine-readable route, queue, delivery-count, and contrast evidence](../artifacts/qa-2026-10-23/qa-evidence.json)
- Reproduction helpers: `artifacts/qa-2026-10-23/qa-worker.ts` and `qa-smoke.ts`. They operate on the isolated copy and synthetic records. The directory is ignored by Git; retain it with the report if moving this assessment elsewhere.

No production code fixes were applied. This report records the tested behavior and a proposed improvement backlog.
