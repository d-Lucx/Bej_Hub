import type { OfficeDialogue } from './office-types.ts';

export type SentimentLabel = 'positive' | 'neutral' | 'negative';

const REASSURANCE_PHRASES: Array<{ phrase: string; weight: number; cue: string }> = [
  { phrase: 'zero ambient privilege bleed', weight: 1.4, cue: 'perimeter intact' },
  { phrase: 'no silent failures', weight: 1.1, cue: 'safe fallback' },
  { phrase: 'never losing', weight: 1.1, cue: 'checkpoint intact' },
  { phrase: 'without losing', weight: 1.0, cue: 'state preserved' },
  { phrase: 'zero overwrites', weight: 1.3, cue: 'zero overwrites' },
  { phrase: 'zero-count', weight: 0.4, cue: 'edge-case verified' },
  { phrase: 'not blocked', weight: 0.9, cue: 'unblocked' },
  { phrase: 'without discarding', weight: 0.9, cue: 'partial work preserved' },
  { phrase: 'zero access', weight: 0.5, cue: 'sandbox isolated' },
  { phrase: 'never cross', weight: 0.6, cue: 'boundary protected' },
  { phrase: 'without making autonomous', weight: 0.5, cue: 'guardrail active' },
];

const POSITIVE_CUES: Array<{ term: string; weight: number }> = [
  { term: 'good morning', weight: 1.1 },
  { term: 'excellent', weight: 1.1 },
  { term: 'approved', weight: 1.2 },
  { term: 'granted', weight: 1.1 },
  { term: 'synchronized', weight: 1.0 },
  { term: 'synced', weight: 1.0 },
  { term: 'verified', weight: 1.1 },
  { term: 'complete', weight: 0.9 },
  { term: 'completed', weight: 1.1 },
  { term: 'recovered', weight: 1.2 },
  { term: 'reconnected', weight: 1.1 },
  { term: 'cleanly', weight: 0.9 },
  { term: 'intact', weight: 0.9 },
  { term: 'orderly', weight: 0.9 },
  { term: 'steady', weight: 0.8 },
  { term: 'ready', weight: 0.7 },
  { term: 'armed', weight: 0.6 },
  { term: 'covered', weight: 0.8 },
  { term: 'resolved', weight: 1.0 },
  { term: 'healthy', weight: 1.0 },
  { term: 'preserved', weight: 0.9 },
  { term: 'protected', weight: 0.8 },
  { term: 'shines', weight: 0.9 },
  { term: 'passed', weight: 1.1 },
  { term: 'cleared', weight: 1.0 },
  { term: 'swish', weight: 0.6 },
  { term: 'hoot', weight: 0.5 },
  { term: 'helpful', weight: 0.9 },
  { term: 'welcome', weight: 0.8 },
];

const NEGATIVE_CUES: Array<{ term: string; weight: number }> = [
  { term: 'holding until', weight: 1.35 },
  { term: 'blocked', weight: 1.3 },
  { term: 'denied', weight: 1.3 },
  { term: 'error', weight: 1.4 },
  { term: 'fault', weight: 1.3 },
  { term: 'offline', weight: 1.2 },
  { term: 'unavailable', weight: 1.2 },
  { term: 'unreachable', weight: 1.2 },
  { term: 'stale', weight: 0.9 },
  { term: 'missed', weight: 1.0 },
  { term: 'exhausted', weight: 1.3 },
  { term: 'rate-limit', weight: 1.2 },
  { term: 'rate limit', weight: 1.2 },
  { term: 'truncated', weight: 1.1 },
  { term: 'emergency stop', weight: 1.4 },
  { term: 'violation', weight: 1.4 },
  { term: 'rejected', weight: 1.2 },
  { term: 'failed', weight: 1.3 },
  { term: 'crashed', weight: 1.4 },
  { term: 'clouds', weight: 0.9 },
  { term: 'paused', weight: 0.7 },
  { term: 'unverified', weight: 0.6 },
  { term: 'dispatched? no', weight: 0.6 },
  { term: 'will not be sent', weight: 0.35 },
  { term: 'remains queued', weight: 0.6 },
  { term: 'waiting', weight: 0.65 },
  { term: 'conflict', weight: 1.1 },
];

/** Keyword estimates for display. Counts use the supplied dialogue records. */
export function classifyDialogueSentiment(text: string) {
  let normalized = text.toLowerCase();
  let rawScore = 0;
  const matchedCues: string[] = [];

  for (const item of REASSURANCE_PHRASES) {
    if (normalized.includes(item.phrase)) {
      rawScore += item.weight;
      matchedCues.push(item.cue);
      normalized = normalized.replaceAll(item.phrase, ' ');
    }
  }

  for (const [cues, sign] of [[POSITIVE_CUES, 1], [NEGATIVE_CUES, -1]] as const) {
    for (const cue of cues) {
      const escaped = cue.term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      if (!new RegExp(`\\b${escaped}\\b`).test(normalized)) continue;
      rawScore += sign * cue.weight;
      matchedCues.push(cue.term);
    }
  }

  const score = Math.max(-1, Math.min(1, rawScore / 2.2));
  const sentiment: SentimentLabel = score >= .22 ? 'positive' : score <= -.22 ? 'negative' : 'neutral';
  return { sentiment, score, matchedCues, method: 'keyword_estimate' as const };
}

export function analyzeAllDialogues(dialogues: readonly OfficeDialogue[]) {
  return dialogues.map(dialogue => ({ ...dialogue, ...classifyDialogueSentiment(dialogue.text) }));
}

type AnalyzedDialogue = ReturnType<typeof analyzeAllDialogues>[number];
const emptyCounts = () => ({ positive: 0, neutral: 0, negative: 0, total: 0 });

export function buildHouseSentimentSummary(dialogues: readonly AnalyzedDialogue[], houseByAgent: ReadonlyMap<string, string>) {
  const counts = new Map<string, ReturnType<typeof emptyCounts>>();
  for (const dialogue of dialogues) {
    const house = houseByAgent.get(dialogue.agentId) ?? 'Unknown';
    const row = counts.get(house) ?? emptyCounts();
    row[dialogue.sentiment]++;
    row.total++;
    counts.set(house, row);
  }
  return [...counts].map(([house, row]) => ({ house, ...row }));
}

export function buildSentiment24hTrend(dialogues: readonly AnalyzedDialogue[], now = new Date()) {
  const hour = 3600000;
  const end = now.getTime();
  const start = end - 24 * hour;
  const counts = Array.from({ length: 24 }, () => emptyCounts());
  for (const dialogue of dialogues) {
    const at = Date.parse(dialogue.at);
    if (!Number.isFinite(at) || at < start || at > end) continue;
    const row = counts[Math.min(23, Math.floor((at - start) / hour))];
    row[dialogue.sentiment]++;
    row.total++;
  }
  return counts.map((row, index) => ({ at: new Date(start + (index + 1) * hour).toISOString(), ...row }));
}
