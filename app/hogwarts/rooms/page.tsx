import { headers } from 'next/headers';
import { hostedOffice } from '../../../src/hogwarts/connection';
import { trustedLocal } from '../../../src/hogwarts/local-owner';
import { privateLaunchOwnerAccess } from '../../../src/hogwarts/codex-launch-operator';
import { readCastleRoomsWorkspace } from '../../../src/hogwarts/rooms-workspace';
import RoomsClient from './rooms-client';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const metadata = { title: 'Castle rooms · Bej Hub' };

async function roomsContent() {
  const request = new Request('http://127.0.0.1:3000/hogwarts/rooms', { headers: await headers() });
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
        <a className="hw-secondary" href="/hogwarts/rooms">
          Retry
        </a>
      </>
    );
  }
}

export default async function CastleRoomsPage() {
  return (
    <main className="hw-main">
      <nav className="hw-control-buttons" aria-label="Castle Rooms page links">
        <a href="/hogwarts?mode=live" className="hw-back">
          ← Back to the Great Hall
        </a>
        <a href="/hogwarts/operator" className="hw-secondary">
          Operator console
        </a>
        <a href="/hogwarts/research" className="hw-secondary">
          Research launch
        </a>
      </nav>
      <div className="hw-page-heading">
        <div>
          <p className="hw-eyebrow">THE CASTLE / WINGS &amp; ROOMS</p>
          <h1>Hogwarts Castle Rooms</h1>
          <p>Headmaster&apos;s Office advisory, House common rooms, specialized classrooms, and bounded wings.</p>
        </div>
      </div>
      <div className="hw-connect-card">{await roomsContent()}</div>
    </main>
  );
}
