import { headers } from 'next/headers';
import { hostedOffice } from '../../../src/hogwarts/connection';
import { trustedLocal } from '../../../src/hogwarts/local-owner';
import { privateLaunchOwnerAccess } from '../../../src/hogwarts/codex-launch-operator';
import { readOperatorSnapshot } from '../../../src/hogwarts/operator-handler';
import OperatorConsole from './operator-console';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const metadata = { title: 'Operator console · Bej Hub' };

async function operatorContent() {
  const request = new Request('http://127.0.0.1:3000/hogwarts/operator', { headers: await headers() });
  if (hostedOffice() || !trustedLocal(request)) {
    return <p>Operator controls are available in the local Hub on the laptop.</p>;
  }
  const reconnect = (
    <>
      <p>Connect your local owner session to access worker admission, emergency stop, QA inbox, and agent controls.</p>
      <a className="hw-secondary" href="/hogwarts/connect?next=operator">
        Connect owner
      </a>
    </>
  );
  if (!(await privateLaunchOwnerAccess(request))) return reconnect;
  try {
    const initial = await readOperatorSnapshot();
    if (!(await privateLaunchOwnerAccess(request))) return reconnect;
    return <OperatorConsole initial={initial} />;
  } catch {
    return (
      <>
        <p role="alert">Operator console state could not be loaded.</p>
        <a className="hw-secondary" href="/hogwarts/operator">
          Retry
        </a>
      </>
    );
  }
}

export default async function OperatorPage() {
  return (
    <main className="hw-main">
      <nav className="hw-control-buttons" aria-label="Operator page links">
        <a href="/hogwarts?mode=live" className="hw-back">
          ← Back to the Great Hall
        </a>
        <a href="/hogwarts/rooms" className="hw-secondary">
          Castle rooms
        </a>
        <a href="/hogwarts/research" className="hw-secondary">
          Research launch
        </a>
      </nav>
      <div className="hw-page-heading">
        <div>
          <p className="hw-eyebrow">THE CASTLE / OPERATOR CONSOLE</p>
          <h1>Operator console</h1>
          <p>Control local worker admission, observational budgets, emergency stop, QA handoffs, agent profiles, and engines.</p>
        </div>
      </div>
      <div className="hw-connect-card">{await operatorContent()}</div>
    </main>
  );
}
