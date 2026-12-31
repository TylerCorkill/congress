import { describe, expect, it } from '@jest/globals';
import { BILL_TYPES } from './format';
import { ACTION_EXAMPLES, HISTORY_EXAMPLES, OFFICIAL } from './sentences.examples';

describe('the sentence examples', () => {
  it('has enough actions and histories, of all eight types', () => {
    expect(ACTION_EXAMPLES.length).toBeGreaterThanOrEqual(280);
    expect(HISTORY_EXAMPLES.length).toBeGreaterThanOrEqual(20);
    expect(new Set(HISTORY_EXAMPLES.map((h) => h.type))).toEqual(new Set(BILL_TYPES));
    expect(HISTORY_EXAMPLES.some((h) => h.actions.length === 0)).toBe(true);
    for (const type of ['s', 'sres', 'sjres', 'sconres']) {
      expect(HISTORY_EXAMPLES.some((h) => h.type === type)).toBe(true);
    }
    expect(HISTORY_EXAMPLES.some((h) => h.latestAction?.text === 'Held at the desk.')).toBe(true);
  });

  it('lists each action once', () => {
    const keys = ACTION_EXAMPLES.map((e) => [e.congress, e.type, e.number, e.date, e.code, e.text].join('|'));
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('keeps each action’s forms in step with its kind', () => {
    for (const e of ACTION_EXAMPLES) {
      if (e.kind === 'official' || e.kind === 'empty') {
        const want = e.kind === 'official' ? OFFICIAL : '';
        expect([e.sentence, e.dated, e.row]).toEqual([want, want, undefined]);
        continue;
      }
      expect(e.sentence).toMatch(/\.$/);
      if (e.kind === 'received') expect(e.dated).toBe(e.sentence);
      else expect(e.dated.replace(/ on [A-Z][a-z]+\u00a0\d+(, \d{4})?/, '')).toBe(e.sentence);
      if (e.row) expect(e.row.endsWith(e.sentence)).toBe(true);
    }
  });

  it('says "It now goes" only for the current Congress', () => {
    for (const e of ACTION_EXAMPLES) {
      if (e.congress !== e.currentCongress) expect(e.sentence).not.toContain('It now goes');
    }
  });
});
