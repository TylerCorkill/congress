import { describe, expect, it } from 'vitest';
import { billStage, sponsorName, sponsorTag, stageText, supportersText } from './bills';

describe('bills', () => {
  it('names stages as the designs do', () => {
    expect(stageText('Committee')).toBe('In committee');
    expect(stageText('Law')).toBe('Became law');
    expect(stageText('Passed House')).toBe('Passed House');
  });
  it('names sponsors', () => {
    expect(sponsorName({ fullName: 'Rep. DeFazio, Peter A. [D-OR-4]' })).toBe('Rep. DeFazio, Peter A.');
    expect(sponsorName({ firstName: 'Peter', lastName: 'DeFazio' })).toBe('Peter DeFazio');
    expect(sponsorName({ lastName: 'Solo' })).toBe('Solo');
  });
  it('tags sponsors', () => {
    expect(sponsorTag({ party: 'D', state: 'OR', district: 4 })).toBe('D-OR-4');
    expect(sponsorTag({ party: 'R', state: 'TX', district: null })).toBe('R-TX');
    expect(sponsorTag({ party: 'R', state: 'TX', district: 0 })).toBe('R-TX');
    expect(sponsorTag({ fullName: 'Sen. Cruz, Ted [R-TX]' })).toBe('R-TX');
    expect(sponsorTag({ fullName: 'No bracket', party: 'I' })).toBe('I');
    expect(sponsorTag({})).toBe('');
  });
  it('counts supporters', () => {
    expect(supportersText(null)).toBe('Supporter count unavailable');
    expect(supportersText(1)).toBe('1 supporter: sponsor + 0 cosponsors');
    expect(supportersText(2)).toBe('2 supporters: sponsor + 1 cosponsor');
    expect(supportersText(10)).toBe('10 supporters: sponsor + 9 cosponsors');
    expect(supportersText(0)).toBe('0 supporters: sponsor + 0 cosponsors');
  });
  it('infers a list stage', () => {
    expect(billStage({ laws: [{}] })).toBe('Law');
    expect(billStage({ laws: [], latestAction: { text: 'Passed Senate' } })).toBe('Passed Senate');
    expect(billStage({})).toBe('Introduced');
  });
});
