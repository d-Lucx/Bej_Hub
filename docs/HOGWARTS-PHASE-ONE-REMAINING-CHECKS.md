# Remaining Phase 1 acceptance

The daytime plan → assignment → desktop reminder and exact repeat-note closeout are verified. Phase 1 still has the gates below. Tests of code are separate from the owner's live observations. These instructions authorize no new message, reminder, source edit or calendar event by themselves.

## Current evidence

| Area | Current result | What remains |
| --- | --- | --- |
| Desktop reminder | Owner saw the requested 13:00 Manila repeat; one dispatch, no duplicate across actual Secretary outage/restart and exact request replay. | Quiet-hour and laptop sleep behavior. |
| Source completion | Exact approved repeat checkbox changed with byte-verified backup; spent preview refused. | Dedicated source-change/deletion and competing-review cases. |
| Outlook | Completed-source preview refused; no event published. | Extended stale/changed approval cases; any real publication requires separate exact approval. |
| Discord | Read-only application/channel API check passed, zero writes/messages. Dedicated preview-first scripts tested. | Targeted registration, restricted reader and owner-visible status reply now verified; approved current-user logon task running. Remaining today/attention/review, denial and next-logon acceptance; optional Secretary reminder test. |
| Remote offline | Local unavailable/stale/reconnect behavior verified for a real Secretary outage. | Authenticated remote heartbeat/status service is unimplemented. Laptop-off remote acceptance remains blocked on that implementation. |

## Quiet hours and laptop sleep

Quiet hours are **22:00–06:00 Asia/Manila**. Current dispatch expires reminders more than 30 minutes late; it does not implement the planned routine catch-up summary. Do not change Windows time or quiet-hour configuration to manufacture a passing result.

For an owner-run overnight acceptance, use a new dedicated, non-sensitive task, not the already-sent acceptance tasks:

1. Review and explicitly arm one Desktop reminder for a valid future **21:55–22:00 Manila** task. Verify the exact date, destination and queue record. Leave Discord off.
2. Save work and put the laptop to sleep before 21:55. This is a manual owner action; do not suspend it during an active agent operation.
3. Wake around 22:05 Manila, still inside quiet hours, and check the actual native worker is running. There should be no routine notification during quiet hours. Inspect the queue without rearming.
4. After the reminder is over 30 minutes late, verify it becomes missed with no new delivery. Record the actual times/status/attempt count. If the worker was not running, record that limitation rather than claiming quiet hours were tested.
5. At the next non-quiet interval, confirm it does not silently resend the expired task. A catch-up summary is a future feature and should remain unchecked.

This covers sleep into quiet hours. It does not establish a remote offline status service. No owner-marked urgency bypass has been implemented or verified.

## Source-change and concurrent-review guards

Use only a new disposable note in `Bej Hub Acceptance`, with a fresh task and reviewed backup. Do not alter personal notes for acceptance.

1. Preview one source-checkbox completion in native Secretary without applying it.
2. Manually change that dedicated note, then try the earlier review. Expect stale-source refusal; the manual edit must remain intact. Do not reuse an old approval to force a write.
3. Separately preview a fresh disposable task, then move/delete only its dedicated test note. Expect unavailable/stale refusal rather than a completed task. Restore the note through normal file/backup controls.
4. For competing Hub updates, use two authenticated tabs on the same loopback host and a disposable project/brief. Save one change, then submit the competing stale change. Expect conflict/refresh rather than silently overwriting the winning version. Keep assignments manual; do not launch AI work.
5. Record the visible refusal and verify only the intended file/record changed. Do not edit queue/approval databases directly.

Code tests cover these classes of guards; actual native/browser cases must be recorded separately before marking live acceptance complete.

## Outlook approvals

Open the native review and inspect the exact task, date/time and Bej-owned destination calendar. Cancel/preview is sufficient for initial inspection; it does not authorize publication.

For extended stale-review acceptance, use a disposable source task and separately review the precise proposed calendar operation. A source/date/lock change must invalidate an older preview or approval. An expired approval must be refused. Never change the system clock, edit approval storage or publish/delete an event solely to close a checkbox. If the existing UI cannot exercise a case safely, retain it as a code-tested/open-live case.

Any actual publish/replacement/removal needs the owner's exact operation approval. No attendees or invitations should be introduced. The already-completed repeat task's refused Outlook preview is recorded; it is not evidence of a successful event publication.

## Discord and remote acceptance

Follow [Discord setup](HOGWARTS-DISCORD-SETUP.md). Record registration, owner/channel restriction, all four read views and absence of unintended model/queue startup. Secretary message/reminder testing is a separate opt-in operation.

Automatic offline responses from another device need an approved remote heartbeat receiver, authenticated outbound reports, last-contact expiry and a remote responder that never starts cloud execution. Until that exists, an offline laptop produces an unavailable bot, not an authoritative remote status reply. Do not expose Secretary's loopback service or credentials to work around this boundary.
