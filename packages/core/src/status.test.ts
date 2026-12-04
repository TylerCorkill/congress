import { describe, expect, it } from 'vitest';
import { congressFixture } from './testing/fixtures';
import { SHORT_STAGE, STAGES, milestonesFromActions, progressFromActions, stageClass, stageFromLatest, stagesFor } from './status';

describe('stageFromLatest', () => {
  it('defaults to Introduced', () => {
    expect(stageFromLatest()).toBe('Introduced');
    expect(stageFromLatest(null)).toBe('Introduced');
    expect(stageFromLatest({ text: 'Something unrelated' })).toBe('Introduced');
  });

  // Every RULES entry, by each of its action codes and by its text.
  it.each([
    ['36000', 'Law'], ['E40000', 'Law'],
    ['31000', 'Vetoed'], ['E50000', 'Vetoed'],
    ['28000', 'To President'], ['E20000', 'To President'],
    ['17000', 'Passed Senate'],
    ['8000', 'Passed House'],
    ['9000', 'Failed'], ['18000', 'Failed'],
    ['5000', 'Committee'], ['14000', 'Committee'], ['H11100', 'Committee'], ['H12100', 'Committee'],
    ['1000', 'Introduced'], ['10000', 'Introduced'],
  ])('reads action code %s as %s', (code, stage) => {
    expect(stageFromLatest({ actionCode: code })).toBe(stage);
  });

  it('reads numeric action codes', () => {
    expect(stageFromLatest({ actionCode: 36000 })).toBe('Law');
  });

  it.each([
    ['Became Public Law No: 118-47.', 'Law'],
    ['Became Private Law No: 118-1.', 'Law'],
    ['Became law without signature.', 'Law'],
    ['Signed by President.', 'Law'],
    ['Vetoed by President.', 'Vetoed'],
    ['Veto message received in Senate.', 'Vetoed'],
    ['Presented to President.', 'To President'],
    ['Passed Senate without amendment by Unanimous Consent.', 'Passed Senate'],
    ['Passed/agreed to in Senate: Passed Senate with an amendment.', 'Passed Senate'],
    ['Resolution agreed to in Senate without amendment.', 'Passed Senate'],
    ['Passed House (Amended) by the Yeas and Nays: 219 - 213.', 'Passed House'],
    ['Passed/agreed to in House: On passage Passed by recorded vote.', 'Passed House'],
    ['On passage Passed without objection.', 'Passed House'],
    ['Resolution agreed to in House.', 'Passed House'],
    ['Motion to reconsider laid on the table Agreed to without objection.', 'Passed House'],
    ['Failed of passage in Senate.', 'Failed'],
    ['On passage Failed to pass by recorded vote.', 'Failed'],
    ['Referred to the House Committee on Ways and Means.', 'Committee'],
    ['Reported by the Committee on Finance.', 'Committee'],
    ['Subcommittee Hearings Held.', 'Committee'],
    ['Introduced in House', 'Introduced'],
  ])('reads %j as %s', (text, stage) => {
    expect(stageFromLatest({ text })).toBe(stage);
  });

  it('takes the first rule that matches, in priority order', () => {
    // Text mentions both a committee and becoming law: Law wins.
    expect(stageFromLatest({ text: 'Committee notes it became public law' })).toBe('Law');
    // A Committee code with Passed House text: Passed House comes first in RULES.
    expect(stageFromLatest({ actionCode: '5000', text: 'Passed House' })).toBe('Passed House');
    // Vetoed beats To President.
    expect(stageFromLatest({ actionCode: '28000', text: 'Vetoed by President' })).toBe('Vetoed');
  });
});

describe('progressFromActions', () => {
  it('starts at Introduced', () => {
    const p = progressFromActions([]);
    expect(p).toEqual({ stage: 'Introduced', reached: new Set(['Introduced']), terminal: null });
  });

  it('implies Committee once a chamber passes it', () => {
    const p = progressFromActions([{ actionCode: '8000' }]);
    expect([...p.reached]).toEqual(['Introduced', 'Passed House', 'Committee']);
    expect(p.stage).toBe('Passed House');
  });

  it('implies both chambers once it reaches the President', () => {
    const p = progressFromActions([{ text: 'Presented to President.' }]);
    expect(STAGES.filter((s) => p.reached.has(s))).toEqual(['Introduced', 'Committee', 'Passed House', 'Passed Senate', 'To President']);
    expect(p.stage).toBe('To President');
  });

  it('keeps the first terminal outcome', () => {
    const p = progressFromActions([{ text: 'Referred to committee' }, { actionCode: '9000' }, { actionCode: '31000' }]);
    expect(p.terminal).toBe('Failed');
    expect(p.stage).toBe('Failed');
  });

  it('drops a veto once the bill became law (veto overridden)', () => {
    const p = progressFromActions([{ actionCode: '31000' }, { actionCode: '36000' }]);
    expect(p.terminal).toBeNull();
    expect(p.stage).toBe('Law');
  });

  it('reads a recorded history: H.R. 2882 became law', () => {
    const { actions } = congressFixture<{ actions: { actionCode?: string; text: string; actionDate: string }[] }>(
      'bill/118/hr/2882/actions@limit=250&offset=0',
    );
    const p = progressFromActions(actions);
    expect(p.stage).toBe('Law');
    expect(STAGES.every((s) => p.reached.has(s))).toBe(true);
    const m = milestonesFromActions(actions);
    expect(m.get('Law')?.actionDate).toBe('2024-03-23');
    expect(m.get('Introduced')?.actionDate).toBe('2023-04-26');
  });
});

describe('milestonesFromActions', () => {
  it('keeps the earliest action for each stage, Vetoed and Failed included', () => {
    const actions = [
      { actionDate: '2024-03-01', text: 'Passed House' },
      { actionDate: '2024-01-01', text: 'Introduced in House' },
      { actionDate: '2024-02-01', text: 'Passed House again' },
      { actionDate: '2024-04-01', text: 'Vetoed by President' },
      { actionDate: '2024-05-01', text: 'nothing to see' },
    ];
    const m = milestonesFromActions(actions);
    expect([...m.keys()]).toEqual(['Introduced', 'Passed House', 'Vetoed']);
    expect(m.get('Passed House')).toBe(actions[2]);
    // The input is not reordered.
    expect(actions[0].actionDate).toBe('2024-03-01');
  });
});

describe('stagesFor', () => {
  it('runs bills through both chambers and the President', () => {
    expect(stagesFor('hr')).toEqual(['Introduced', 'Committee', 'Passed House', 'Passed Senate', 'To President', 'Law']);
    expect(stagesFor('S', 'Senate')).toEqual(['Introduced', 'Committee', 'Passed Senate', 'Passed House', 'To President', 'Law']);
  });
  it('keeps simple resolutions in their chamber', () => {
    expect(stagesFor('hres', 'House')).toEqual(['Introduced', 'Committee', 'Passed House']);
    expect(stagesFor('SRES', 'Senate')).toEqual(['Introduced', 'Committee', 'Passed Senate']);
  });
  it('skips the President for concurrent resolutions', () => {
    expect(stagesFor('hconres')).toEqual(['Introduced', 'Committee', 'Passed House', 'Passed Senate']);
    expect(stagesFor('sconres', 'Senate')).toEqual(['Introduced', 'Committee', 'Passed Senate', 'Passed House']);
  });
});

describe('stageClass', () => {
  it('maps stages to their tone class', () => {
    expect(['Law', 'To President', 'Passed House', 'Passed Senate', 'Vetoed', 'Failed', 'Committee'].map(stageClass)).toEqual([
      'law', 'president', 'passed', 'passed', 'bad', 'bad', '',
    ]);
    expect(SHORT_STAGE['To President']).toBe('Pres.');
  });
});
