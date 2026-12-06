import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  changeTemporaryTeams,
  readTemporaryTeams,
} from '../src/hogwarts/temporary-teams.ts';

test('Room of Requirement bounded temporary teams enforce TTL expiry, idempotency, archive, and cleanup without secret leaks', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'hw-temp-teams-'));
  let clock = new Date('2026-11-26T00:00:00Z');
  try {
    const empty = await readTemporaryTeams(dir, () => clock);
    assert.equal(empty.revision, 0);
    assert.equal(empty.teams.length, 0);

    // Reject secret patterns inside scopeNote or invalid TTL.
    await assert.rejects(
      changeTemporaryTeams(
        {
          action: 'create_temporary_team',
          teamId: 'sprint-alpha',
          title: 'Sprint Alpha',
          projectId: '1'.repeat(24),
          memberIds: ['hermione-granger', 'harry-potter'],
          ttlMinutes: 60,
          scopeNote: 'Use sk-proj-secret1234567890abcdef',
          expectedRevision: 0,
          idempotencyKey: 'team-bad-secret',
        },
        { directory: dir, now: () => clock },
      ),
      /credential|secret/i,
    );

    const created = await changeTemporaryTeams(
      {
        action: 'create_temporary_team',
        teamId: 'sprint-alpha',
        title: 'Sprint Alpha',
        projectId: '1'.repeat(24),
        memberIds: ['hermione-granger', 'harry-potter'],
        ttlMinutes: 30,
        scopeNote: 'Bounded documentation & test cleanup sprint',
        expectedRevision: 0,
        idempotencyKey: 'team-create-1',
      },
      { directory: dir, now: () => clock },
    );
    assert.equal(created.replayed, false);
    assert.equal(created.state.revision, 1);
    assert.equal(created.state.teams.length, 1);
    assert.equal(created.state.teams[0].status, 'active');

    // Exact replay returns stored revision cleanly.
    const replay = await changeTemporaryTeams(
      {
        action: 'create_temporary_team',
        teamId: 'sprint-alpha',
        title: 'Sprint Alpha',
        projectId: '1'.repeat(24),
        memberIds: ['hermione-granger', 'harry-potter'],
        ttlMinutes: 30,
        scopeNote: 'Bounded documentation & test cleanup sprint',
        expectedRevision: 0,
        idempotencyKey: 'team-create-1',
      },
      { directory: dir, now: () => clock },
    );
    assert.equal(replay.replayed, true);
    assert.equal(replay.state.revision, 1);

    // Advance clock past TTL -> read evaluates status as expired automatically.
    clock = new Date('2026-11-26T00:35:00Z');
    const expiredRead = await readTemporaryTeams(dir, () => clock);
    assert.equal(expiredRead.teams[0].status, 'expired');

    // Cleanup removes expired team and records archive summary.
    const cleaned = await changeTemporaryTeams(
      {
        action: 'cleanup_expired_teams',
        expectedRevision: 1,
        idempotencyKey: 'team-cleanup-1',
      },
      { directory: dir, now: () => clock },
    );
    assert.equal(cleaned.state.revision, 2);
    assert.equal(cleaned.state.teams.length, 0);
    assert.equal(cleaned.state.archivedCount, 1);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
