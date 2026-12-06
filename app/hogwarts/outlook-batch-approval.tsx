'use client';

import { useState } from 'react';
import type { SecretarySnapshot } from '../../src/hogwarts/contracts';
import type { OutlookPreview, OutlookReceipt } from '../../src/hogwarts/outlook-bridge';

export default function OutlookBatchApproval({ snapshot }: { snapshot: SecretarySnapshot }) {
  const [preview, setPreview] = useState<OutlookPreview>();
  const [receipt, setReceipt] = useState<OutlookReceipt>();
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const [reviewRequired, setReviewRequired] = useState(false);
  if (!snapshot.plan || !snapshot.vaultMatchesConfiguredOffice) return null;
  const planId = snapshot.plan.id;

  async function submit(action: 'preview' | 'approve') {
    if (busy || (action === 'approve' && !preview)) return;
    const body = action === 'preview'
      ? { action, date: snapshot.date, planId, snapshotVersion: snapshot.snapshotVersion }
      : { action, previewId: preview!.previewId, payloadDigest: preview!.payloadDigest, versionTag: preview!.versionTag };
    setBusy(true);
    setStatus('');
    setReceipt(undefined);
    try {
      const response = await fetch('/api/hogwarts/outlook', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
      });
      if (!response.ok) {
        setPreview(undefined);
        if (action === 'approve' && response.status >= 500) {
          setReviewRequired(true);
          setStatus('The approval outcome is unconfirmed. Review Outlook in Secretary before preparing another batch.');
        } else {
          setStatus(response.status === 409 ? 'The approval, calendar, or plan changed. Refresh the plan and review a fresh preview.'
            : 'The Outlook bridge could not complete this request. Check your local owner connection and Secretary.');
        }
      } else if (action === 'preview') {
        setPreview(await response.json() as OutlookPreview);
      } else {
        const result = await response.json() as OutlookReceipt;
        setReceipt(result);
        setPreview(undefined);
        setReviewRequired(result.state !== 'complete');
      }
    } catch {
      setPreview(undefined);
      if (action === 'approve') setReviewRequired(true);
      setStatus(action === 'approve' ? 'The approval outcome is unconfirmed. Check Secretary before preparing another batch.'
        : 'The Outlook preview is unavailable.');
    } finally {
      setBusy(false);
    }
  }

  return <section aria-label="Outlook batch approval">
    <h3>Outlook calendar batch</h3>
    {!preview && <button type="button" disabled={busy || reviewRequired} onClick={() => void submit('preview')}>Preview Outlook changes</button>}
    {preview && <>
      <p>Destination <strong>{preview.destination}</strong> · {preview.timeZone} · Expires <time dateTime={preview.expiresAt}>{preview.expiresAt}</time></p>
      <ol className="h4-text-list">{preview.operations.map(({ kind, fields }, index) => <li key={index}>
        <strong>{kind === 'create' ? 'Create' : 'Update'} · {fields.subject}</strong>
        <span><time dateTime={fields.start}>{fields.start}</time> to <time dateTime={fields.end}>{fields.end}</time></span>
        <span>Exported fields · subject, start, end, Outlook time zone ({fields.providerTimeZone})</span>
        {'transactionId' in fields && <span>Transaction ID {fields.transactionId} · Show as {fields.showAs} · Outlook reminder off</span>}
      </li>)}</ol>
      <button type="button" disabled={busy} onClick={() => void submit('approve')}>Approve and apply exact batch</button>{' '}
      <button type="button" disabled={busy} onClick={() => setPreview(undefined)}>Cancel preview</button>
    </>}
    {busy && <p role="status">Waiting for Secretary…</p>}
    {status && <p role="alert">{status}</p>}
    {receipt && <p role="status">{receipt.completedCount} confirmed · {receipt.failedCount} need review.
      {receipt.state !== 'complete' && ' Inspect Secretary before preparing another batch.'}</p>}
  </section>;
}
