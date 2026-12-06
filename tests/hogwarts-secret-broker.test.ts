import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createScopedSecretBroker,
  SecretReferenceSchema,
} from '../src/hogwarts/secret-broker.ts';

test('secret broker enforces provider isolation, never exposes raw secrets in listings or errors', () => {
  const rawCodexToken = 'sk-proj-very-secret-test-value-123456';
  const broker = createScopedSecretBroker([
    {
      ref: 'secret:codex-chatgpt',
      provider: 'codex',
      envVar: 'CODEX_SESSION_SECRET',
      value: rawCodexToken,
    },
    {
      ref: 'secret:discord-bot',
      provider: 'discord',
      envVar: 'DISCORD_BOT_TOKEN',
      value: 'discord-raw-token-987654',
    },
  ]);

  assert.equal(SecretReferenceSchema.safeParse('secret:codex-chatgpt').success, true);
  assert.equal(SecretReferenceSchema.safeParse(rawCodexToken).success, false);

  const redacted = broker.listRedacted();
  assert.equal(redacted.length, 2);
  assert.doesNotMatch(JSON.stringify(redacted), /sk-proj|discord-raw-token/);

  assert.equal(broker.resolveForProvider('secret:codex-chatgpt', 'codex'), rawCodexToken);
  assert.throws(
    () => broker.resolveForProvider('secret:discord-bot', 'codex'),
    err => err instanceof Error && !err.message.includes('discord-raw-token') && /provider/i.test(err.message),
  );
  assert.throws(
    () => broker.resolveForProvider('secret:missing-ref', 'codex'),
    /unknown/i,
  );
});
