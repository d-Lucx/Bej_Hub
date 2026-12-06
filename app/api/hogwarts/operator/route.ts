import { createOperatorHandlers } from '../../../../src/hogwarts/operator-handler.ts';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const { GET, POST } = createOperatorHandlers();
