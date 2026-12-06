import React from 'react';
import { secretaryReviewLink } from '../../src/hogwarts/secretary-review';

export default function SecretaryReviewHandoff({preview,remote=false}:{preview:boolean;remote?:boolean}) {
  const sources=secretaryReviewLink('sources',preview,remote);
  const outlook=secretaryReviewLink('outlook',preview,remote);
  return <section className="hw-connections" aria-labelledby="secretary-review-title">
    <div><h2 id="secretary-review-title">Source and Outlook reviews</h2><span className="hw-pill">OWNER REVIEW</span></div>
    <p>Use your authenticated Secretary workspace on the laptop. Open it from the Secretary tray or Start-Bej launcher if sign-in is required. Authentication belongs to that workspace tab; these links carry no credentials.</p>
    <dl>
      <div><dt>Source task edits</dt><dd>In Source inbox, choose the task, select “Propose task edit”, then review and approve the exact preview.</dd></div>
      <div><dt>Outlook publication</dt><dd>In Today, open the saved draft and choose “Review Outlook calendar changes”. Review the destination, titles and times before approving those blocks.</dd></div>
    </dl>
    {sources&&outlook?<div className="hw-plan-tools"><a className="hw-secondary" href={sources} rel="noreferrer" referrerPolicy="no-referrer">Open Secretary Source inbox</a><a className="hw-secondary" href={outlook} rel="noreferrer" referrerPolicy="no-referrer">Open Secretary Today</a></div>:<p className="hw-fine">{preview?'Preview: instructions only. Live review links are disabled.':'Remote view: open the authenticated Secretary workspace directly on your laptop.'}</p>}
    <p className="hw-fine">Opening a review does not approve a change. Source edits and Outlook publication keep their existing exact approvals in Secretary.</p>
  </section>;
}
