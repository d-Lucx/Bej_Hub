'use client';

import React, { useId, useMemo } from 'react';
import { max, scaleBand, scaleLinear, utcFormat } from 'd3';
import type { OfficeDialogue } from '../../lib/hogwarts/office-types.ts';
import { analyzeAllDialogues, buildHouseSentimentSummary, buildSentiment24hTrend } from '../../lib/hogwarts/dialogueSentiment.ts';

const series = ['positive', 'neutral', 'negative'] as const;
const colors = { positive: '#84CAAD', neutral: '#B2A0D3', negative: '#EE978B' };
const formatHour = utcFormat('%b %d, %H:%M UTC');

export function SentimentDashboard({ dialogues, agents, now, simulated = false, sessionOnly = false }: {
  dialogues: readonly OfficeDialogue[]; agents: readonly { id: string; house: string }[]; now: Date; simulated?: boolean; sessionOnly?: boolean;
}) {
  const heading = useId();
  const model = useMemo(() => {
    const end = now.getTime();
    const start = end - 86400000;
    const scoped = dialogues.filter(dialogue => {
      const at = Date.parse(dialogue.at);
      return at >= start && at <= end;
    });
    const analyzed = analyzeAllDialogues(scoped);
    const hourly = buildSentiment24hTrend(analyzed, now);
    const x = scaleBand(hourly.map(point => point.at), [8, 350]).padding(.22);
    const y = scaleLinear([0, max(hourly, point => point.total) || 1], [73, 8]);
    return { hourly, x, y, houses: buildHouseSentimentSummary(analyzed, new Map(agents.map(agent => [agent.id, agent.house]))), count: analyzed.length };
  }, [dialogues, agents, now]);

  return <figure className="hwv-chart" aria-labelledby={heading}>
    <figcaption id={heading}>24-hour dialogue sentiment</figcaption>
    {model.count ? <>
      <p className="hwv-muted">{model.count} {simulated ? 'simulated' : 'recorded'} {model.count === 1 ? 'message' : 'messages'}{sessionOnly ? ' this session' : ''} · Keyword estimate</p>
      <svg viewBox="0 0 360 95" aria-hidden="true" focusable="false">
        <path d="M8 73H350" className="hwv-axis" />
        {model.hourly.map(point => {
          let cumulative = 0;
          return series.map(label => {
            const previous = cumulative;
            cumulative += point[label];
            return point[label] > 0 && <rect key={`${point.at}/${label}`} x={model.x(point.at)} y={model.y(cumulative)}
              width={model.x.bandwidth()} height={model.y(previous) - model.y(cumulative)} fill={colors[label]} />;
          });
        })}
        <text x={8} y={91}>24 hours ago</text><text x={350} y={91} textAnchor="end">Now</text>
      </svg>
      <div className="hwv-scroll" tabIndex={0} aria-label="Sentiment by house"><table>
        <thead><tr><th scope="col">House</th><th scope="col">Positive</th><th scope="col">Neutral</th><th scope="col">Negative</th></tr></thead>
        <tbody>{model.houses.map(row => <tr key={row.house}><th scope="row">{row.house}</th><td>{row.positive}</td><td>{row.neutral}</td><td>{row.negative}</td></tr>)}</tbody>
      </table></div>
      <details><summary>Hourly dialogue counts</summary><ul className="hwv-tree-list">
        {model.hourly.map(point => <li key={point.at}>{formatHour(new Date(point.at))} · {point.total ? `Positive ${point.positive}, neutral ${point.neutral}, negative ${point.negative}` : simulated ? 'No simulated dialogue' : 'No recorded dialogue'}</li>)}
      </ul></details>
    </> : <p className="hwv-muted">{simulated ? 'No simulated dialogue' : 'No recorded dialogue'} {sessionOnly ? 'this session' : 'in this period'}. Sentiment is unknown.</p>}
  </figure>;
}
