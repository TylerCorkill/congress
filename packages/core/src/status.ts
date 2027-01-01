// Bill status derivation. congress.gov has no single "status" field, so the stage
// is inferred from action codes (Library of Congress codes) and action text.
// Pure: used by list rows, the bill page and the fingerprint.
//
// An action whose whole wording is known (wordings.ts) gives the stage its sentence says, so the
// two can't disagree. The rest are read by their action code or by words in the text.

import { agreedBetweenChambers, cleanText, originChamber, otherChamber, readWording, STAGE_RULES, vitiatedPassage, type Chamber, type Wording } from './wordings';

export const STAGES = ['Introduced', 'Committee', 'Passed House', 'Passed Senate', 'To President', 'Law'] as const;
export type Stage = (typeof STAGES)[number] | 'Vetoed' | 'Failed';

type ActionLike = { actionCode?: string | number; text?: string; actionDate?: string };

/** The stage one action shows, with the chamber whose vote failed, or the one that agreed with the other. */
type Read = { stage: Stage; chamber?: Chamber; by?: Chamber };

const passed = (chamber: Chamber): Stage => `Passed ${chamber}`;

function fromWording({ outcome, chamber }: Wording, type: string): Read {
  const origin = originChamber(type);
  // Anything the second chamber does short of passing it leaves the bill passed by the first.
  const waiting: Stage = chamber && chamber !== origin ? passed(origin) : 'Committee';
  switch (outcome) {
    case 'introduced':
      return { stage: 'Introduced' };
    case 'passed':
    case 'passedWithChanges':
    case 'agreed':
    case 'agreedWithChanges':
      return { stage: passed(chamber!) };
    case 'failed':
      return { stage: 'Failed', chamber };
    case 'received':
      return { stage: passed(origin) };
    case 'presented':
      return { stage: 'To President' };
    case 'vetoed':
    case 'pocketVetoed':
    case 'overrideFailed':
      return { stage: 'Vetoed' };
    case 'signed':
    case 'law':
      return { stage: 'Law' };
    // Committee steps, calendars and the motions that leave a bill where it was.
    default:
      return { stage: waiting };
  }
}

// history: the action is one of a bill's whole list, not all we know about it.
function read(action: ActionLike, type: string, history: boolean): Read | null {
  const text = action.text ?? '';
  const wording = readWording(text, type);
  if (wording) return fromWording(wording, type);
  const clean = cleanText(text);
  // About another measure, the resolution that sets the terms of debate.
  if (/^Rule H\. ?Res\./.test(clean)) return null;
  // It follows failed votes as well as passed ones, so the vote itself is what counts.
  if (history && /^(?:On )?[Mm]otion to reconsider/.test(clean)) return null;
  const origin = originChamber(type);
  if (clean === 'Held at the desk' && origin === 'Senate') return { stage: 'Passed Senate' };
  // Only a measure both chambers have passed gets this far.
  if (agreedBetweenChambers(text)) {
    const by: Chamber = /^(?:(?:Resolving differences -- Senate actions|Conference report agreed to in Senate): )?Senate /.test(clean) ? 'Senate' : 'House';
    return { stage: passed(otherChamber(origin)), by };
  }
  const rule = STAGE_RULES.find((r) => r.codes.includes(String(action.actionCode || '')) || r.re.test(text));
  if (!rule) return null;
  const said = /\bin (?:the )?(House|Senate)\b/.exec(clean)?.[1] as Chamber | undefined;
  return rule.stage === 'Failed' ? { stage: 'Failed', chamber: said ?? origin } : { stage: rule.stage };
}

// Best-guess stage from a single latestAction (lists, where there's no full history).
export function stageFromLatest(latestAction: ActionLike | null | undefined, type: string): Stage {
  return (latestAction && read(latestAction, type, false)?.stage) || 'Introduced';
}

// Oldest first. The API lists newest first, same-day actions included, so reverse before sorting.
const inOrder = <A extends ActionLike>(actions: A[]) =>
  [...actions].reverse().sort((a, b) => String(a.actionDate ?? '').localeCompare(String(b.actionDate ?? '')));

export type Progress = { stage: Stage; reached: Set<Stage>; terminal: 'Vetoed' | 'Failed' | null };

// Full progress from the complete action history.
export function progressFromActions(actions: ActionLike[], type: string): Progress {
  const reached = new Set<Stage>(['Introduced']);
  const failed = new Set<Chamber>();
  let vetoed = false;
  for (const a of inOrder(actions)) {
    const taken = vitiatedPassage(a.text ?? '');
    if (taken) reached.delete(passed(taken));
    const r = read(a, type, true);
    if (!r) continue;
    if (r.stage === 'Vetoed') vetoed = true;
    else if (r.stage === 'Failed') failed.add(r.chamber!);
    else {
      reached.add(r.stage);
      // A later passage in the same chamber clears its failure.
      if (r.stage === 'Passed House') failed.delete('House');
      if (r.stage === 'Passed Senate') failed.delete('Senate');
      if (r.by) {
        reached.add(passed(r.by));
        failed.delete(r.by);
      }
    }
  }
  const terminal: Progress['terminal'] = reached.has('Law') ? null : vetoed ? 'Vetoed' : failed.size ? 'Failed' : null;
  // Anything past committee implies it cleared committee (or was discharged).
  if (reached.has('Passed House') || reached.has('Passed Senate')) reached.add('Committee');
  if (reached.has('To President') || reached.has('Law')) {
    reached.add('Passed House');
    reached.add('Passed Senate');
  }
  const order = STAGES.filter((s) => reached.has(s));
  return { stage: terminal || order[order.length - 1], reached, terminal };
}

// The first action that reached each stage (including Vetoed; for Failed the latest, which is the
// failure that stands). Stages implied but never dated are absent.
export function milestonesFromActions<A extends ActionLike>(actions: A[], type: string): Map<Stage, A> {
  const first = new Map<Stage, A>();
  for (const a of inOrder(actions)) {
    const taken = vitiatedPassage(a.text ?? '');
    if (taken) first.delete(passed(taken));
    const stage = read(a, type, true)?.stage;
    if (stage && (stage === 'Failed' || !first.has(stage))) first.set(stage, a);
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
