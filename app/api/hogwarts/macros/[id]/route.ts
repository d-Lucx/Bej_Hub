import { triageHandlers } from '../../../../../src/hogwarts/triage-handler.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return triageHandlers.deleteMacro(request, (await params).id);
}
