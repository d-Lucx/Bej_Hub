import { headers } from 'next/headers';
import { hostedOffice } from '../../../src/hogwarts/connection';
import { trustedLocal } from '../../../src/hogwarts/local-owner';
import { privateLaunchOwnerAccess } from '../../../src/hogwarts/codex-launch-operator';
import { readCastleRoomsWorkspace } from '../../../src/hogwarts/rooms-workspace';
import RoomsClient from './rooms-client';

export default async function Workspace() {
  const request = new Request('http://127.0.0.1:3000/hogwarts', { headers: await headers() });
  if (hostedOffice() || !trustedLocal(request)) {
    return <p>Castle rooms are available in the local Hub on the laptop.</p>;
  }
  const reconnect = (
    <>
      <p>Connect your local owner session to explore Castle wings and Headmaster advisory tools.</p>
      <a className="hw-secondary" href="/hogwarts/connect?next=rooms">
        Connect owner
      </a>
    </>
  );
  if (!(await privateLaunchOwnerAccess(request))) return reconnect;
  try {
    const initial = await readCastleRoomsWorkspace();
    if (!(await privateLaunchOwnerAccess(request))) return reconnect;
    return <RoomsClient initial={initial} />;
  } catch {
    return (
      <>
        <p role="alert">Castle rooms workspace could not be loaded.</p>
        <a className="hw-secondary" href="/hogwarts?panel=rooms">
          Retry
        </a>
      </>
    );
  }
}
