'use client';

import React, { useEffect, useState } from 'react';
import type { QueuedRunSummary, TaskEvidenceResponse, TaskEvidenceSummary } from '../../src/hogwarts/task-evidence-handler';

const checkLabels: Record<TaskEvidenceSummary['checkOutcome'], string> = {
  passed: 'Passed', failed: 'Failed', output_limit: 'Output limit reached', timeout: 'Timed out', interrupted: 'Interrupted',
};
const runLabels: Record<QueuedRunSummary['state'], string> = {
  reserved: 'Reserved', running: 'Running', completed: 'Completed', failed: 'Failed',
  recovered: 'Recovered', unknown: 'Needs review',
};

export default function TaskNativeEvidence({ projectId, taskId }: { projectId: string; taskId: string }) {
  const [expanded, setExpanded] = useState(false);
  const [result, setResult] = useState<TaskEvidenceResponse>();
  const [error, setError] = useState('');
  const evidence = result?.evidence;
  const queued = result?.queuedRuns ?? [];

  useEffect(() => {
    if (!expanded) return;
    const controller = new AbortController();
    const query = new URLSearchParams({ projectId, taskId });
    fetch(`/api/hogwarts/task-evidence?${query}`, { cache: 'no-store', signal: controller.signal })
      .then(async response => {
        if (response.status === 401) {
          if (!controller.signal.aborted) setError('Connect your local owner session.');
          return;
        }
        if (!response.ok) throw new Error('Historical run evidence is unavailable.');
        const result: TaskEvidenceResponse = await response.json();
        if (!controller.signal.aborted) setResult(result);
      })
      .catch(() => {
        if (!controller.signal.aborted) setError('Historical run evidence is unavailable.');
      });
    return () => controller.abort();
  }, [expanded, projectId, taskId]);

  return <details className="hw-project-history hw-native-evidence" onToggle={event => {
    const open = event.currentTarget.open;
    setExpanded(open);
    if (!open) { setResult(undefined); setError(''); }
  }}>
    <summary>Historical run evidence</summary>
    {expanded && (result ? <div>
      {evidence && <>
        <p><strong>Independent QA</strong> · {evidence.verdict === 'passed' ? 'Passed' : 'Changes requested'}</p>
        <p><strong>Focused check</strong> · {checkLabels[evidence.checkOutcome]}</p>
        <p>Development run <code>{evidence.developmentRunId}</code></p>
        <p>QA run <code>{evidence.qaRunId}</code></p>
      </>}
      {queued.map(run => <p key={run.runId}>
        <strong>Queued run</strong> · {runLabels[run.state]} <code>{run.runId}</code>
        {run.terminalEvent && <> · Run event {run.terminalEvent.revision} {run.terminalEvent.acknowledged ? 'acknowledged' : 'awaiting acknowledgment'}</>}
      </p>)}
      {result.queuedRunsUnavailable ? <p role="status">Queued run evidence is unavailable.</p> :
        !evidence && !queued.length && <p role="status">No historical run evidence attached.</p>}
    </div> : <p role="status">{error || 'Loading historical run evidence…'}</p>)}
  </details>;
}
