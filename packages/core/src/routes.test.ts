import { describe, expect, it } from 'vitest';
import { CURRENT_CONGRESS } from './format';
import {
  amendmentHref, apiHref, billHref, collectionHref, houseVoteHref, legHref, memberHref, searchHref, senateVoteHref, voteHref, votesHref, withParams,
} from './routes';

describe('routes', () => {
  it('builds detail hrefs', () => {
    expect(billHref(119, 'HR', 1)).toBe('/bill/119/hr/1');
    expect(memberHref('C001133')).toBe('/member/C001133');
    expect(amendmentHref(118, 'SAMDT', 5)).toBe('/amendment/118/samdt/5');
    expect(houseVoteHref(118, 1, 2)).toBe('/house-vote/118/1/2');
    expect(senateVoteHref(118, 2, 3)).toBe('/vote/senate/118/2/3');
    expect(voteHref('Senate', 118, 2, 3)).toBe('/vote/senate/118/2/3');
    expect(voteHref('House', 118, 2, 3)).toBe('/house-vote/118/2/3');
  });
  it('builds list hrefs', () => {
    expect(votesHref()).toBe('/votes');
    expect(votesHref({ chamber: 'house', congress: 118, session: '' })).toBe('/votes?chamber=house&congress=118');
    expect(searchHref('hr 1')).toBe('/search?q=hr+1');
    expect(searchHref('hr 1', CURRENT_CONGRESS)).toBe('/search?q=hr+1');
    expect(searchHref('hr 1', 118)).toBe('/search?q=hr+1&congress=118');
    expect(collectionHref('treaties')).toBe('/browse/treaties');
    expect(collectionHref('treaties', { congress: 118 })).toBe('/browse/treaties?congress=118');
  });
  it('links bills or amendments, or nothing', () => {
    expect(legHref(118, 'hr', 1)).toBe('/bill/118/hr/1');
    expect(legHref(118, 'SUAMDT', 1)).toBe('/amendment/118/suamdt/1');
    expect(legHref(118, 'xyz', 1)).toBeNull();
  });
  it('maps api.congress.gov URLs to routes', () => {
    expect(apiHref('https://api.congress.gov/v3/bill/118/HR/2882?format=json')).toBe('/bill/118/hr/2882');
    expect(apiHref('https://api.congress.gov/v3/amendment/118/SAMDT/1/')).toBe('/amendment/118/samdt/1');
    expect(apiHref('https://api.congress.gov/v3/committee/senate/ssju00#x')).toBe('/committee/senate/ssju00');
    expect(apiHref('https://api.congress.gov/v3/law/118')).toBeNull();
    expect(apiHref('https://example.com/bill/1')).toBeNull();
    expect(apiHref(undefined)).toBeNull();
  });
  it('drops empty params', () => {
    expect(withParams('/x', { a: '', b: null, c: undefined, d: false, e: 0, f: 'y', g: true })).toBe('/x?e=0&f=y&g=true');
    expect(withParams('/x', {})).toBe('/x');
  });
});
