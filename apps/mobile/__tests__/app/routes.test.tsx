import { describe, expect, jest, test } from '@jest/globals';
import type { ComponentType } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { render, screen } from '@testing-library/react-native';

jest.mock('~/screens/browse/AmendmentScreen', () => require('@congress/test-utils/fixtures/mobile-stubs').stubModule());
jest.mock('~/screens/BillScreen', () => require('@congress/test-utils/fixtures/mobile-stubs').stubModule());
jest.mock('~/screens/browse/RecordScreens', () => require('@congress/test-utils/fixtures/mobile-stubs').stubModule());
jest.mock('~/screens/browse/BrowseScreens', () => require('@congress/test-utils/fixtures/mobile-stubs').stubModule());
jest.mock('~/screens/browse/CommitteeScreens', () => require('@congress/test-utils/fixtures/mobile-stubs').stubModule());
jest.mock('~/screens/fingerprint/FingerprintScreen', () => require('@congress/test-utils/fixtures/mobile-stubs').stubModule());
jest.mock('~/screens/browse/SenateScreens', () => require('@congress/test-utils/fixtures/mobile-stubs').stubModule());
jest.mock('~/screens/votes/RollCallScreens', () => require('@congress/test-utils/fixtures/mobile-stubs').stubModule());
jest.mock('~/screens/BillsScreen', () => require('@congress/test-utils/fixtures/mobile-stubs').stubModule());
jest.mock('~/screens/MemberScreen', () => require('@congress/test-utils/fixtures/mobile-stubs').stubModule());
jest.mock('~/screens/MembersScreen', () => require('@congress/test-utils/fixtures/mobile-stubs').stubModule());
jest.mock('~/screens/SearchScreen', () => require('@congress/test-utils/fixtures/mobile-stubs').stubModule());
jest.mock('~/screens/VotesScreen', () => require('@congress/test-utils/fixtures/mobile-stubs').stubModule());

const R = '../../app/(tabs)/(bills,members,votes,browse,search)';
type Route = { default: ComponentType };
type Case = [name: string, load: () => Route, screen: string, valid: Record<string, string>, props: Record<string, unknown>];

// Each route file: valid params -> its screen with the parsed props; `{}` -> Not found.
const CASES: Case[] = [
  ['amendment', () => require(`${R}/amendment/[congress]/[type]/[number]`), 'AmendmentScreen', { congress: '119', type: 'hamdt', number: '5' }, { congress: 119, type: 'hamdt', number: '5' }],
  ['bill', () => require(`${R}/bill/[congress]/[type]/[number]`), 'BillScreen', { congress: '119', type: 'hr', number: '1', tab: 'text' }, { congress: 119, type: 'hr', number: 1, tab: 'text' }],
  ['bound record', () => require(`${R}/bound-congressional-record/[year]/[month]/[day]`), 'BoundRecordScreen', { year: '2024', month: '3', day: '4' }, { year: 2024, month: 3, day: 4 }],
  ['collection', () => require(`${R}/browse/[key]`), 'CollectionScreen', { key: 'nominations', congress: '118' }, { colKey: 'nominations' }],
  ['meeting', () => require(`${R}/committee-meeting/[congress]/[chamber]/[id]`), 'MeetingScreen', { congress: '118', chamber: 'house', id: '1234' }, { congress: 118, chamber: 'house', id: '1234' }],
  ['print', () => require(`${R}/committee-print/[congress]/[chamber]/[jacket]`), 'PrintScreen', { congress: '118', chamber: 'senate', jacket: '9' }, { congress: 118, chamber: 'senate', jacket: 9 }],
  ['report', () => require(`${R}/committee-report/[congress]/[type]/[number]`), 'ReportScreen', { congress: '118', type: 'hrpt', number: '3' }, { congress: 118, type: 'hrpt', number: 3 }],
  ['committee', () => require(`${R}/committee/[chamber]/[code]`), 'CommitteeScreen', { chamber: 'senate', code: 'ssju00' }, { chamber: 'senate', code: 'ssju00' }],
  ['crs', () => require(`${R}/crsreport/[id]`), 'CrsScreen', { id: 'R12345' }, { id: 'R12345' }],
  ['daily record', () => require(`${R}/daily-congressional-record/[volume]/[issue]`), 'DailyRecordScreen', { volume: '170', issue: '12' }, { volume: 170, issue: 12 }],
  ['fingerprint', () => require(`${R}/fingerprint/[congress]`), 'FingerprintScreen', { congress: '119', party: 'd' }, { congress: 119, area: '' }],
  ['hearing', () => require(`${R}/hearing/[congress]/[chamber]/[jacket]`), 'HearingScreen', { congress: '118', chamber: 'house', jacket: '5' }, { congress: 118, jacket: 5 }],
  ['house communication', () => require(`${R}/house-communication/[congress]/[type]/[number]`), 'CommunicationScreen', { congress: '118', type: 'ec', number: '7' }, { prefix: 'house-communication', type: 'ec', number: 7 }],
  ['requirement', () => require(`${R}/house-requirement/[number]`), 'RequirementScreen', { number: '8' }, { number: 8, offset: 0 }],
  ['house vote', () => require(`${R}/house-vote/[congress]/[session]/[roll]`), 'HouseVoteScreen', { congress: '118', session: '2', roll: '30' }, { congress: 118, session: 2, roll: 30 }],
  ['member', () => require(`${R}/member/[id]`), 'MemberScreen', { id: 'p000197', tab: 'cosponsored' }, { id: 'P000197', tab: 'cosponsored' }],
  ['nomination', () => require(`${R}/nomination/[congress]/[id]`), 'NominationScreen', { congress: '119', id: '1272-5' }, { congress: 119, id: '1272-5' }],
  ['senate communication', () => require(`${R}/senate-communication/[congress]/[type]/[number]`), 'CommunicationScreen', { congress: '118', type: 'pom', number: '2' }, { prefix: 'senate-communication', type: 'pom' }],
  ['treaty part', () => require(`${R}/treaty/[congress]/[number]/[suffix]`), 'TreatyScreen', { congress: '117', number: '4', suffix: 'a' }, { number: 4, suffix: 'a' }],
  ['treaty', () => require(`${R}/treaty/[congress]/[number]/index`), 'TreatyScreen', { congress: '117', number: '4' }, { congress: 117, number: 4 }],
  ['senate vote', () => require(`${R}/vote/senate/[congress]/[session]/[roll]`), 'SenateVoteScreen', { congress: '118', session: '1', roll: '12' }, { congress: 118, session: 1, roll: 12 }],
];

const shownProps = (name: string) => JSON.parse(screen.getByTestId(`screen:${name}`).props.children as string) as unknown;

describe('route files', () => {
  test.each(CASES)('%s: valid params render the screen with the parsed props', async (_name, load, name, params, props) => {
    jest.mocked(useLocalSearchParams).mockReturnValue(params as never);
    const Page = load().default;
    await render(<Page />);
    expect(shownProps(name)).toMatchObject(props);
  });

  test.each(CASES)('%s: bad params render Not found', async (_name, load) => {
    jest.mocked(useLocalSearchParams).mockReturnValue({} as never);
    const Page = load().default;
    await render(<Page />);
    expect(screen.getByText('Not found', { exact: true })).toBeTruthy();
  });

  test('routes without required params render their screen with the parsed query', async () => {
    const cases: [() => Route, string, Record<string, string>, object][] = [
      [() => require(`${R}/index`), 'BillsScreen', { congress: '118', chamber: 'house' }, { params: { congress: 118, chamber: 'house' } }],
      [() => require(`${R}/members`), 'MembersScreen', { state: 'or' }, { params: { state: 'OR' } }],
      [() => require(`${R}/votes`), 'VotesScreen', { chamber: 'senate' }, { chamber: 'senate' }],
      [() => require(`${R}/search`), 'SearchScreen', { q: 'hr 1' }, { q: 'hr 1' }],
      [() => require(`${R}/browse/index`), 'HubScreen', {}, {}],
    ];
    for (const [load, name, params, props] of cases) {
      jest.mocked(useLocalSearchParams).mockReturnValue(params as never);
      const Page = load().default;
      const { unmount } = await render(<Page />);
      expect(shownProps(name)).toMatchObject(props);
      await unmount();
    }
  });
});
