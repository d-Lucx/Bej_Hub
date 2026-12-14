'use client';
import { useState } from 'react';
import type { CastleRoomsWorkspace } from '../../../src/hogwarts/rooms-workspace';
import type { OfficeDialogue } from '../../../src/lib/hogwarts/office-types';
import type { RoomOccupancySample } from '../../../src/lib/hogwarts/roomOccupancy';
import { CastleTelemetry } from '../../../src/components/hogwarts/CastleTelemetry';

const WING_LABELS: Record<string, string> = {
  core: 'Core Sanctuary & Operations',
  house: 'House Common Rooms',
  classroom: 'Specialized Classrooms',
  restricted: 'Bounded / Restricted Rooms',
};
const occupancy: readonly RoomOccupancySample[] = [];

export default function RoomsClient({ initial }: { initial: CastleRoomsWorkspace }) {
  const [selectedWing, setSelectedWing] = useState<string>('all');
  const [query, setQuery] = useState('');
  const [answer, setAnswer] = useState<string>('');
  const [dialogues, setDialogues] = useState<OfficeDialogue[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const libraryAgents = initial.agents.filter(agent => agent.status !== 'disabled');
  const [libAgent, setLibAgent] = useState(libraryAgents[0]?.agentId ?? '');
  const [libQuery, setLibQuery] = useState('');
  const [libHits, setLibHits] = useState<Array<{ path: string; updatedAt: string; digest: string }>>([]);
  const [libNote, setLibNote] = useState('');
  const [libError, setLibError] = useState('');
  const [diffPath, setDiffPath] = useState('Hogwarts Office/Policies/workspace-rules.md');
  const [diffContent, setDiffContent] = useState('');
  const [diffResult, setDiffResult] = useState<string>('');
  const [diffError, setDiffError] = useState('');

  const wings = ['all', 'core', 'house', 'classroom', 'restricted'];
  const visibleRooms = initial.rooms.filter(
    room => selectedWing === 'all' || room.wing === selectedWing,
  );

  async function askDumbledore(e: React.FormEvent) {
    e.preventDefault();
    if (!query.trim()) return;
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/hogwarts/operator', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'ask_headmaster', query: query.trim() }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(typeof body?.error === 'string' ? body.error : 'Headmaster query refused.');
      const reply = typeof body.answer === 'string' ? body.answer : '';
      setAnswer(reply);
      if (reply && body.version === 1 && body.modelStarted === false) {
        const entry = { id: crypto.randomUUID(), agentId: 'albus-dumbledore', text: reply, at: new Date().toISOString() };
        setDialogues(previous => [...previous.slice(-99), entry]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Headmaster query failed.');
    } finally {
      setBusy(false);
    }
  }

  async function searchLibrary(e: React.FormEvent) {
    e.preventDefault();
    if (!libQuery.trim()) return;
    setBusy(true);
    setLibError('');
    setLibNote('');
    setLibHits([]);
    try {
      const res = await fetch('/api/hogwarts/operator', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'search_vault_library', agentId: libAgent, query: libQuery.trim() }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(typeof body?.error === 'string' ? body.error : 'Library search refused.');
      setLibHits(Array.isArray(body.hits) ? body.hits : []);
      setLibNote(`Searched scoped prefixes (${(body.scopePrefixes ?? []).join(', ')}) — ${body.hits?.length ?? 0} match(es), no personal diaries exposed.`);
    } catch (err) {
      setLibError(err instanceof Error ? err.message : 'Library search failed.');
    } finally {
      setBusy(false);
    }
  }

  async function previewPolicyDiff(e: React.FormEvent) {
    e.preventDefault();
    if (!diffPath.trim() || !diffContent.trim()) return;
    setBusy(true);
    setDiffError('');
    setDiffResult('');
    try {
      const res = await fetch('/api/hogwarts/operator', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'preview_vault_policy_diff',
          relativePath: diffPath.trim(),
          proposedContent: diffContent,
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(typeof body?.error === 'string' ? body.error : 'Policy diff preview refused.');
      setDiffResult(
        `Preview only (${body.changeKind === 'create' ? 'new policy' : 'existing note'}, writes: ${body.writes}, changed: ${String(body.changed)}). Diff SHA-256: ${body.diffDigest}`,
      );
    } catch (err) {
      setDiffError(err instanceof Error ? err.message : 'Policy diff preview failed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="hw-operator-stack">
      <section className="hw-operator-card" aria-labelledby="rooms-headmaster-heading">
        <div className="hw-section-bar">
          <div>
            <p className="hw-eyebrow">HEADMASTER&apos;S OFFICE · SAVED-STATE ADVISORY</p>
            <h2 id="rooms-headmaster-heading">Ask Dumbledore (Saved State Only · No Model Run)</h2>
          </div>
          <span className="hw-pill">
            {initial.attention.counts.blocked} BLOCKED · {initial.attention.counts.approval_required} APPROVALS
          </span>
        </div>
        <form onSubmit={e => void askDumbledore(e)} className="hw-operator-form">
          <label>
            Ask about saved tasks, blockers, or attention
            <input
              type="text"
              maxLength={200}
              value={query}
              placeholder="e.g. blocked, operator, review"
              onChange={e => setQuery(e.target.value)}
            />
          </label>
          <button type="submit" className="hw-primary" disabled={busy || !query.trim()}>
            {busy ? 'Reading…' : 'Ask saved state'}
          </button>
        </form>
        {error && (
          <p className="hw-alert" role="alert">
            {error}
          </p>
        )}
        {answer && (
          <p className="hw-pilot-effects" role="status">
            {answer}
          </p>
        )}
      </section>

      <section className="hw-operator-card" aria-labelledby="rooms-wings-heading">
        <div className="hw-section-bar">
          <div>
            <p className="hw-eyebrow">THE CASTLE WINGS</p>
            <h2 id="rooms-wings-heading">Rooms, Houses, Classrooms &amp; Boundaries</h2>
          </div>
          <div className="hw-control-buttons" role="group" aria-label="Filter castle wings">
            {wings.map(w => (
              <button
                key={w}
                type="button"
                className={selectedWing === w ? 'hw-primary' : 'hw-secondary'}
                aria-pressed={selectedWing === w}
                onClick={() => setSelectedWing(w)}
              >
                {w === 'all' ? 'All rooms' : WING_LABELS[w] ?? w}
              </button>
            ))}
          </div>
        </div>
        <div className="hw-table-scroll" tabIndex={0} role="region" aria-labelledby="rooms-wings-heading">
          <table className="hw-op-table">
            <thead>
              <tr>
                <th>Room</th>
                <th>Wing</th>
                <th>Status</th>
                <th>Boundary &amp; Live Summary</th>
                <th>Open</th>
              </tr>
            </thead>
            <tbody>
              {visibleRooms.map(room => (
                <tr key={room.roomId}>
                  <td>
                    <strong>{room.title}</strong>
                  </td>
                  <td>{room.wing}</td>
                  <td>
                    {room.roomId === 'chamber-of-secrets'
                      ? 'Disabled by default (explicit owner gate)'
                      : `${room.status} · ${room.defaultEnabled ? 'enabled' : 'disabled'}`}
                  </td>
                  <td>
                    {room.purpose}
                    {room.roomId === 'trophy-room' && ` (${initial.runCount} ledger run(s) recorded)`}
                    {room.roomId === 'hospital-wing' && ` (${initial.failedOrRecoveredCount} failed/recovered)`}
                    {room.roomId === 'room-of-requirement' && ` (${initial.temporaryTeams.length} temporary team(s))`}
                  </td>
                  <td>
                    {room.defaultEnabled ? (
                      <a className="hw-text-button" href={room.route}>
                        Open
                      </a>
                    ) : (
                      <span className="hw-fine">Disabled</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="hw-operator-card" aria-labelledby="rooms-library-heading">
        <div className="hw-section-bar">
          <div>
            <p className="hw-eyebrow">LIBRARY &amp; RESTRICTED SECTION · SCOPED VAULT WORKSPACE</p>
            <h2 id="rooms-library-heading">Scoped Note Search &amp; Exact Policy-Diff Preview</h2>
          </div>
          <span className="hw-pill">NO PERSONAL DIARIES · READ/PREVIEW ONLY</span>
        </div>
        <form onSubmit={e => void searchLibrary(e)} className="hw-operator-form">
          <label>
            Agent scope
            <select
              value={libAgent}
              onChange={e => {
                setLibAgent(e.target.value);
                setLibHits([]);
                setLibNote('');
                setLibError('');
              }}
              disabled={busy || !libraryAgents.length}
            >
              {!libraryAgents.length && <option value="">No enabled agents</option>}
              {libraryAgents.map(agent => <option key={agent.agentId} value={agent.agentId}>{agent.displayName}</option>)}
            </select>
          </label>
          <label>
            Keyword in the selected agent’s notes
            <input
              type="text"
              maxLength={120}
              value={libQuery}
              placeholder="e.g. architecture, citation, brief"
              onChange={e => setLibQuery(e.target.value)}
            />
          </label>
          <button type="submit" className="hw-primary" disabled={busy || !libAgent || !libQuery.trim()}>
            Search Library
          </button>
        </form>
        {libError && <p className="hw-alert" role="alert">{libError}</p>}
        {libNote && (
          <p className="hw-fine" role="status">
            {libNote}
          </p>
        )}
        {libHits.length > 0 && (
          <ul className="hw-list">
            {libHits.map(hit => (
              <li key={`${hit.path}:${hit.digest}`}>
                <strong>{hit.path}</strong> · <span>{hit.updatedAt}</span> ·{' '}
                <code>{hit.digest.slice(0, 12)}…</code>
              </li>
            ))}
          </ul>
        )}
        <form onSubmit={e => void previewPolicyDiff(e)} className="hw-operator-form">
          <label>
            Hogwarts Office path for diff preview
            <input
              type="text"
              maxLength={200}
              value={diffPath}
              onChange={e => setDiffPath(e.target.value)}
            />
          </label>
          <label>
            Proposed note or policy text (writes disabled)
            <input
              type="text"
              maxLength={500}
              value={diffContent}
              placeholder="Proposed exact policy rule"
              onChange={e => setDiffContent(e.target.value)}
            />
          </label>
          <button type="submit" className="hw-secondary" disabled={busy || !diffContent.trim()}>
            Preview exact diff
          </button>
        </form>
        {diffError && <p className="hw-alert" role="alert">{diffError}</p>}
        {diffResult && (
          <p className="hw-pilot-effects" role="status">
            {diffResult}
          </p>
        )}
      </section>

      <section className="hw-operator-card" aria-labelledby="rooms-wing-telemetry-heading">
        <div className="hw-section-bar">
          <div>
            <p className="hw-eyebrow">DEFENSE AGAINST THE DARK ARTS &amp; HOUSE TELEMETRY</p>
            <h2 id="rooms-wing-telemetry-heading">Wing Activity &amp; Security Boundary Checks</h2>
          </div>
          <span className="hw-pill">AUDIT {initial.securityAudit.overall.toUpperCase()}</span>
        </div>
        <CastleTelemetry dialogues={dialogues} occupancy={occupancy}
          agents={initial.agents.map(agent => ({ id: agent.agentId, house: agent.teamHouse }))} />
        <dl className="hw-pilot-policy">
          <div>
            <dt>Gryffindor (Dev / QA Queue)</dt>
            <dd>{initial.wingTelemetry?.gryffindorTasks ?? 0} task(s) with dev/QA activity</dd>
          </div>
          <div>
            <dt>Ravenclaw (Planned Research)</dt>
            <dd>{initial.wingTelemetry?.ravenclawTasks ?? 0} planned task(s)</dd>
          </div>
          <div>
            <dt>Hufflepuff (Attention Backlog)</dt>
            <dd>{initial.wingTelemetry?.hufflepuffAttention ?? 0} tracked attention item(s)</dd>
          </div>
          <div>
            <dt>Slytherin (Engines &amp; Connectors)</dt>
            <dd>{initial.wingTelemetry?.slytherinIntegrations ?? 0} verified/experimental engine(s)</dd>
          </div>
          {initial.securityAudit.checks.map(check => (
            <div key={check.id}>
              <dt>
                {check.label} ({check.status.toUpperCase()})
              </dt>
              <dd>{check.detail}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="hw-operator-card" aria-labelledby="rooms-assets-heading">
        <div className="hw-section-bar">
          <div>
            <p className="hw-eyebrow">ART, PORTRAITS &amp; ATLAS SPECIFICATIONS</p>
            <h2 id="rooms-assets-heading">Character Sprite States &amp; Asset Provenance</h2>
          </div>
          <span className="hw-pill">{initial.assets.length} ASSETS · {initial.atlases.length} ATLASES</span>
        </div>
        <div className="hw-table-scroll" tabIndex={0} role="region" aria-labelledby="rooms-assets-heading">
          <table className="hw-op-table">
            <thead>
              <tr>
                <th>Asset</th>
                <th>Category</th>
                <th>Spec &amp; Lighting</th>
                <th>Provenance &amp; License</th>
              </tr>
            </thead>
            <tbody>
              {initial.assets.map(asset => (
                <tr key={asset.assetId}>
                  <td>
                    <strong>{asset.assetId}</strong>
                    <div className="hw-fine">{asset.altText}</div>
                  </td>
                  <td>{asset.category}</td>
                  <td>
                    {asset.exportSpec.format} · {asset.exportSpec.width}×{asset.exportSpec.height} ·{' '}
                    {asset.lightingProfile}
                  </td>
                  <td>
                    {asset.provenance} ({asset.license})
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
