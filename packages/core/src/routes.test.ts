import { describe, expect, test } from '@jest/globals';
import { currentCongress } from './format';
import {
  amendmentHref, apiHref, billHref, collectionHref, houseVoteHref, legHref, memberHref, searchHref, senateVoteHref, voteHref, votesHref, withParams,
} from './routes';

describe('withParams', () => {
  test('drops empty values and keeps the rest', () => {
    expect(withParams('/votes', { chamber: 'house', session: '', result: null, sort: false, congress: 119 })).toBe('/votes?chamber=house&congress=119');
  });

  test('returns the base path when nothing is left', () => {
    expect(withParams('/members', { state: '' })).toBe('/members');
  });

  test('keeps zero and true', () => {
    expect(withParams('/x', { a: 0, b: true, c: undefined })).toBe('/x?a=0&b=true');
  });
});

describe('record hrefs', () => {
  test('bills, members, amendments and votes', () => {
    expect(billHref(119, 'HR', 1)).toBe('/bill/119/hr/1');
    expect(memberHref('W000817')).toBe('/member/W000817');
    expect(amendmentHref(119, 'SAMDT', 2)).toBe('/amendment/119/samdt/2');
    expect(houseVoteHref(119, 1, 5)).toBe('/house-vote/119/1/5');
    expect(senateVoteHref(119, 1, 5)).toBe('/vote/senate/119/1/5');
  });
  test('a House vote before the 115th Congress is the Clerk\u2019s page, filed by calendar year', () => {
    expect(houseVoteHref(114, 2, 564)).toBe('https://clerk.house.gov/Votes/2016564');
    expect(voteHref('House', 114, 1, 5)).toBe('https://clerk.house.gov/Votes/20155');
    expect(houseVoteHref(115, 1, 5)).toBe('/house-vote/115/1/5');
    expect(voteHref('Senate', 101, 1, 5)).toBe('/vote/senate/101/1/5');
  });

  test('voteHref picks the chamber', () => {

    expect(voteHref('Senate', 119, 1, 5)).toBe('/vote/senate/119/1/5');
    expect(voteHref('senate', 119, 1, 5)).toBe('/vote/senate/119/1/5');
    expect(voteHref('House', 119, 1, 5)).toBe('/house-vote/119/1/5');
  });
  test('votesHref', () => {
    expect(votesHref()).toBe('/votes');
    expect(votesHref({ chamber: 'house', congress: 118, session: 2 })).toBe('/votes?chamber=house&congress=118&session=2');
    expect(votesHref({ chamber: '' })).toBe('/votes');
  });
  test('searchHref leaves out the current Congress', () => {
    expect(searchHref('hr 1')).toBe('/search?q=hr+1');
    expect(searchHref('hr 1', currentCongress())).toBe('/search?q=hr+1');
    expect(searchHref('hr 1', 117)).toBe('/search?q=hr+1&congress=117');
  });
  test('collectionHref', () => {
    expect(collectionHref('amendments')).toBe('/browse/amendments');
    expect(collectionHref('amendments', { congress: 117, type: '' })).toBe('/browse/amendments?congress=117');
  });
  test.each([
    ['hr', '/bill/119/hr/1'], ['SJRES', '/bill/119/sjres/1'], ['samdt', '/amendment/119/samdt/1'], ['hamdt', '/amendment/119/hamdt/1'], ['pn', null], [undefined, null],
  ])('legHref(%s)', (type, href) => {
    expect(legHref(119, type, 1)).toBe(href);
  });
});

describe('apiHref', () => {
  test.each([
    ['https://api.congress.gov/v3/bill/119/hr/1?format=json', '/bill/119/hr/1'],
    ['https://api.congress.gov/v3/bill/119/HR/1/', '/bill/119/hr/1'],
    ['https://api.congress.gov/v3/amendment/119/SAMDT/2', '/amendment/119/samdt/2'],
    ['https://api.congress.gov/v3/member/W000817#x', '/member/W000817'],
    ['https://api.congress.gov/v3/committee/senate/ssju00', '/committee/senate/ssju00'],
    ['https://api.congress.gov/v3/nomination/119/1272-5', '/nomination/119/1272-5'],
    ['https://api.congress.gov/v3/law/119/pub/1', null],
    ['https://example.com/v3/bill/1', null],
    ['', null],
    [undefined, null],
    [null, null],
  ])('%s', (url, href) => {
    expect(apiHref(url)).toBe(href);
  });
});
