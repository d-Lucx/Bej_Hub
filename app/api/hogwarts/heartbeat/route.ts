import { createHeartbeatHandlers } from '../../../../src/hogwarts/heartbeat-handler.ts';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const { GET, POST } = createHeartbeatHandlers();
