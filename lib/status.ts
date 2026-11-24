// Bill status derivation. congress.gov has no single "status" field, so the stage
// is inferred from action codes (Library of Congress codes) and action text.
// Pure: used by list rows, the bill page and the watchlist snapshots.

export const STAGES = ['Introduced', 'Committee', 'Passed House', 'Passed Senate', 'To President', 'Law'] as const;
export type Stage = (typeof STAGES)[number] | 'Vetoed' | 'Failed';

type ActionLike = { actionCode?: string | number; text?: string; actionDate?: string };

const RULES: { stage: Stage; codes: string[]; re: RegExp }[] = [
  { stage: 'Law', codes: ['36000', 'E40000'], re: /became (public|private) law|became law|signed by (the )?president/i },
  { stage: 'Vetoed', codes: ['31000', 'E50000'], re: /vetoed by president|veto message/i },
  { stage: 'To President', codes: ['28000', 'E20000'], re: /presented to president/i },
  { stage: 'Passed Senate', codes: ['17000'], re: /passed senate|passed\/agreed to in senate|resolution agreed to in senate/i },
  { stage: 'Passed House', codes: ['8000'], re: /passed house|passed\/agreed to in house|on passage passed|resolution agreed to in house|motion to reconsider laid on the table agreed to/i },
  { stage: 'Failed', codes: ['9000', '18000'], re: /failed of passage|failed to pass/i },
  { stage: 'Committee', codes: ['5000', '14000', 'H11100', 'H12100'], re: /referred to|committee|reported by|subcommittee/i },
  { stage: 'Introduced', codes: ['1000', '10000'], re: /introduced/i },
];

const matches = (rule: (typeof RULES)[number], action: ActionLike) =>
  rule.codes.includes(String(action.actionCode || '')) || rule.re.test(action.text || '');

// Best-guess stage from a single latestAction (lists, where there's no full history).
export function stageFromLatest(latestAction?: ActionLike | null): Stage {
  if (!latestAction) return 'Introduced';
  for (const rule of RULES) if (matches(rule, latestAction)) return rule.stage;
  return 'Introduced';
}

export type Progress = { stage: Stage; reached: Set<Stage>; terminal: 'Vetoed' | 'Failed' | null };

// Full progress from the complete action history.
export function progressFromActions(actions: ActionLike[]): Progress {
  const reached = new Set<Stage>(['Introduced']);
  let terminal: Progress['terminal'] = null;
  for (const a of actions) {
    for (const rule of RULES) {
      if (!matches(rule, a)) continue;
      if (rule.stage === 'Vetoed' || rule.stage === 'Failed') terminal ??= rule.stage;
      else reached.add(rule.stage);
      break;
    }
  }
  if (reached.has('Law')) terminal = null;
  // Anything past committee implies it cleared committee (or was discharged).
  if (reached.has('Passed House') || reached.has('Passed Senate')) reached.add('Committee');
  if (reached.has('To President') || reached.has('Law')) {
    reached.add('Passed House');
    reached.add('Passed Senate');
  }
  const order = STAGES.filter((s) => reached.has(s));
  return { stage: terminal || order[order.length - 1], reached, terminal };
}

// The first action that reached each stage (including Vetoed / Failed). Stages
// implied but never dated are absent.
export function milestonesFromActions<A extends ActionLike>(actions: A[]): Map<Stage, A> {
  const first = new Map<Stage, A>();
  const sorted = [...actions].sort((a, b) => String(a.actionDate).localeCompare(String(b.actionDate)));
  for (const a of sorted) {
    const rule = RULES.find((r) => matches(r, a));
    if (rule && !first.has(rule.stage)) first.set(rule.stage, a);
  }
  return first;
}

// Stage list in the order this measure travels. Senate bills go to the Senate
// first; simple resolutions stay in one chamber; concurrent resolutions skip
// the President.
export function stagesFor(type: string, originChamber?: string): Stage[] {
  const t = String(type).toUpperCase();
  const chambers: Stage[] = originChamber === 'Senate' ? ['Passed Senate', 'Passed House'] : ['Passed House', 'Passed Senate'];
  if (t === 'HRES' || t === 'SRES') return ['Introduced', 'Committee', chambers[0]];
  if (t === 'HCONRES' || t === 'SCONRES') return ['Introduced', 'Committee', ...chambers];
  return ['Introduced', 'Committee', ...chambers, 'To President', 'Law'];
}

export function stageClass(stage: string): string {
  if (stage === 'Law') return 'law';
  if (stage === 'To President') return 'president';
  if (stage.startsWith('Passed')) return 'passed';
  if (stage === 'Vetoed' || stage === 'Failed') return 'bad';
  return '';
}

export const SHORT_STAGE: Record<string, string> = {
  Introduced: 'Intro', Committee: 'Cmte', 'Passed House': 'House', 'Passed Senate': 'Senate', 'To President': 'Pres.',
};
