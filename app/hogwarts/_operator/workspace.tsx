import { headers } from 'next/headers';
import { hostedOffice } from '../../../src/hogwarts/connection';
import { trustedLocal } from '../../../src/hogwarts/local-owner';
import { privateLaunchOwnerAccess } from '../../../src/hogwarts/codex-launch-operator';
import { readOperatorSnapshot } from '../../../src/hogwarts/operator-handler';
import OperatorConsole from './operator-console';

export default async function Workspace() {
  const request = new Request('http://127.0.0.1:3000/hogwarts', { headers: await headers() });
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
        <a className="hw-secondary" href="/hogwarts?panel=operator">
          Retry
        </a>
      </>
    );
  }
}
