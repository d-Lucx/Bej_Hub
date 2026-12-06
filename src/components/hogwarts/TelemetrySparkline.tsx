'use client';

import React, { useId, useMemo } from 'react';
import { curveMonotoneX, line, scaleLinear, scaleUtc, utcFormat } from 'd3';
import type { Telemetry, TelemetrySource } from '../../lib/hogwarts/office-types.ts';

interface Point { at: string; value: Telemetry }
type ObservedPoint = { at: string; value: { source: TelemetrySource; value: number } };
const labels = { recorded: 'Recorded', simulated: 'Simulated', unknown: 'Unknown' };
const formatTime = utcFormat('%b %d, %H:%M UTC');
const formatTick = utcFormat('%H:%M');

export function TelemetrySparkline({ title, points, unit = '', maximum }: {
  title: string; points: readonly Point[]; unit?: string; maximum?: number;
}) {
  const heading = useId();
  const model = useMemo(() => {
    const groups: ObservedPoint[][] = [];
    let segment: ObservedPoint[] | undefined;
    for (const point of points) {
      if (point.value.source === 'unknown') { segment = undefined; continue; }
      const known = { at: point.at, value: point.value };
      if (!segment || segment[0].value.source !== known.value.source) {
        segment = [];
        groups.push(segment);
      }
      segment.push(known);
    }
    const observed = groups.flat();
    if (!observed.length) return null;
    const first = new Date(points[0].at);
    const last = new Date(points.at(-1)!.at);
    const x = scaleUtc([first, last], [28, 330]);
    const y = scaleLinear([0, maximum ?? Math.max(1, ...observed.map(point => point.value.value))], [87, 12]);
    const draw = line<ObservedPoint>().x(point => x(new Date(point.at))).y(point => y(point.value.value)).curve(curveMonotoneX);
    return { groups, observed, x, y, draw, ticks: x.ticks(4) };
  }, [points, maximum]);
  const latest = points.at(-1)?.value;
  const hasSimulated = model?.observed.some(point => point.value.source === 'simulated');
  const hasRecorded = model?.observed.some(point => point.value.source === 'recorded');

  return <figure className="hwv-chart hwv-sparkline" aria-labelledby={heading}>
    <figcaption id={heading}>{title}</figcaption>
    <p className="hwv-muted">{latest?.value != null ? <>Latest interval {latest.value}{unit} · {labels[latest.source]}</> : 'Latest interval · Unknown'}</p>
    {model && <>
      <svg viewBox="0 0 360 110" aria-hidden="true" focusable="false">
        <path d="M28 87H330" className="hwv-axis" />
        {model.ticks.map(tick => <text key={tick.toISOString()} x={model.x(tick)} y={105} textAnchor="middle">{formatTick(tick)}</text>)}
        {model.groups.map(group => group.length > 1 && <path key={group[0].at} d={model.draw(group) ?? undefined} className="hwv-telemetry-line" data-source={group[0].value.source} />)}
        {model.observed.map(point => <circle key={point.at} cx={model.x(new Date(point.at))} cy={model.y(point.value.value)} r={3} className="hwv-telemetry-point" data-source={point.value.source} />)}
      </svg>
      <div className="hwv-legend" aria-label="Telemetry legend">
        {hasRecorded && <span data-source="recorded">Recorded</span>}
        {hasSimulated && <span data-source="simulated">Simulated</span>}
        {points.some(point => point.value.source === 'unknown') && <span>Gaps · Unknown</span>}
      </div>
      <details><summary>Hourly values</summary><div className="hwv-scroll" tabIndex={0} aria-label="Hourly telemetry table">
        <table><thead><tr><th scope="col">Interval ending</th><th scope="col">Value</th></tr></thead>
          <tbody>{points.map(({ at, value }) => <tr key={at}><th scope="row">{formatTime(new Date(at))}</th>
            <td>{value.value === null ? 'Unknown' : `${value.value}${unit} (${labels[value.source]})`}</td></tr>)}</tbody>
        </table>
      </div></details>
    </>}
  </figure>;
}
