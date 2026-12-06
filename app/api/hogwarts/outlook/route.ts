import { createOutlookBridgeHandler } from '../../../../src/hogwarts/outlook-bridge.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const GET = createOutlookBridgeHandler();
export const POST = GET;
