import { liveDiscordEnabled } from '../src/hogwarts/connection.ts';
import { gatewayOutboxDirectory } from '../src/hogwarts/discord-lease.ts';
import { enqueueDiscordOutbox } from '../src/hogwarts/discord-outbox.ts';

async function main() {
  const args = process.argv.slice(2);
  if (args.length !== 2 || args[0] !== 'v1.0' || args[1] !== '--confirm' || !liveDiscordEnabled()) {
    throw new Error('Milestone queue is disabled or the explicit confirmation is missing.');
  }
  const result = await enqueueDiscordOutbox({
    idempotencyKey: 'hogwarts-release-v1.0', action: 'event_notice', payload: null,
    correlation: null, event: { kind: 'release_milestone', version: 'v1.0' },
  }, { directory: gatewayOutboxDirectory() });
  console.log(result.status === 'duplicate' ? 'The v1.0 milestone is already recorded.' :
    'The v1.0 milestone is queued for the configured private Discord channel.');
}
void main().catch(() => {
  console.error('Could not queue the v1.0 milestone. Check live Discord opt-in and use v1.0 --confirm.');
  process.exitCode = 1;
});
