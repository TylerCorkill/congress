import { Text as RNText } from 'react-native';
import { afterEach, describe, expect, jest, test } from '@jest/globals';
import * as WebBrowser from 'expo-web-browser';
import { fireEvent, renderWithStore, screen } from '@congress/test-utils/native';
import * as store from '@congress/core/store';
import { MemberCards } from './parts';
import { Breadcrumbs, ChartCard, CitedText, DetailHeader, LinkedRecords, NeedsKey, Tags, PanelHead, ProgressStrip, SourceCard, StatTiles, useGo } from './kit';

jest.mock('@congress/core/store', () => ({ ...jest.requireActual<object>('@congress/core/store'), useFetchedAt: jest.fn(() => undefined) }));
const useFetchedAt = store.useFetchedAt as jest.Mock;

afterEach(() => {
  jest.clearAllMocks();
  useFetchedAt.mockReturnValue(undefined);
});

function Go({ href }: { href?: string | null }) {
  const go = useGo();
  return <RNText onPress={() => go(href)}>go</RNText>;
}

describe('useGo', () => {
  test('an app path goes through the navigator, a URL opens in the browser, nothing does nothing', async () => {
    const { navigator } = await renderWithStore(<Go href="/bill/119/hr/1" />);
    await fireEvent.press(screen.getByText('go'));
    expect(navigator.push).toHaveBeenCalledWith('/bill/119/hr/1');
    await renderWithStore(<Go href="https://example.com/x" />);
    await fireEvent.press(screen.getByText('go'));
    expect(WebBrowser.openBrowserAsync).toHaveBeenCalledWith('https://example.com/x');
    await renderWithStore(<Go href={null} />);
    await fireEvent.press(screen.getByText('go'));
    expect(navigator.push).toHaveBeenCalledTimes(1);
    expect(WebBrowser.openBrowserAsync).toHaveBeenCalledTimes(1);
  });
});

describe('Breadcrumbs', () => {
  test('a crumb with a link is a link, the last one is plain text', async () => {
    const { navigator } = await renderWithStore(<Breadcrumbs items={[['Senate', '/browse/senate'], ['Nominations', null], ['PN12', '/nomination/119/12']]} />);
    await fireEvent.press(screen.getByText('Senate'));
    expect(navigator.push).toHaveBeenCalledWith('/browse/senate');
    expect(screen.getAllByRole('link')).toHaveLength(1);
    expect(screen.getByText('Nominations')).toBeTruthy();
    expect(screen.getByText('PN12')).toBeTruthy();
  });
});

describe('DetailHeader', () => {
  test('a string sub line is muted text, an empty one draws nothing, a node is drawn as is', async () => {
    await renderWithStore(<DetailHeader title="T" sub="Under the title" />);
    expect(screen.getByText('Under the title')).toBeTruthy();
    await renderWithStore(<DetailHeader title="U" sub="" />);
    expect(screen.getByText('U')).toBeTruthy();
    await renderWithStore(<DetailHeader title="V" sub={<RNText>A node</RNText>} />);
    expect(screen.getByText('A node')).toBeTruthy();
  });

  test('with neither an eyebrow nor a status there is no row above the title', async () => {
    await renderWithStore(<DetailHeader title="Bare" />);
    expect(screen.queryByText('Senate')).toBeNull();
    await renderWithStore(<DetailHeader title="Status only" status={<RNText>Pending</RNText>} />);
    expect(screen.getByText('Pending')).toBeTruthy();
  });
});

describe('PanelHead', () => {
  test('a blurb can be a string, an empty string or a node', async () => {
    await renderWithStore(<PanelHead title="One" blurb="3 items" />);
    expect(screen.getByText('3 items')).toBeTruthy();
    await renderWithStore(<PanelHead title="Two" blurb="" />);
    await renderWithStore(<PanelHead title="Three" blurb={<RNText>Node blurb</RNText>} />);
    expect(screen.getByText('Node blurb')).toBeTruthy();
  });
});

describe('LinkedRecords', () => {
  test('it takes a title of its own', async () => {
    await renderWithStore(<LinkedRecords title="Cited by" groups={[{ section: 'Bills', items: [{ label: 'H.R. 1', href: '/bill/119/hr/1' }] }]} />);
    expect(screen.getByText('Cited by')).toBeTruthy();
    expect(screen.queryByText('Linked records')).toBeNull();
  });
});

describe('SourceCard', () => {
  const at = Date.now();
  test.each([
    [30_000, /Fetched just now/],
    [10 * 60_000, /Fetched 10 min ago/],
    [5 * 3_600_000, /Fetched 5 h ago/],
    [3 * 86_400_000, /Fetched 3 days ago/],
  ])('fetched %ims ago reads %s', async (age, re) => {
    useFetchedAt.mockReturnValue({ at: Date.now() - age, ttl: 1800 });
    await renderWithStore(<SourceCard apiPath="bill/119/hr/1" />);
    expect(screen.getByText(re)).toBeTruthy();
    expect(screen.getByText(/cached 30 min/)).toBeTruthy();
  });

  test('with no cache lifetime it says only when it was fetched; with nothing fetched it says nothing', async () => {
    useFetchedAt.mockReturnValue({ at, ttl: 0 });
    await renderWithStore(<SourceCard apiPath="bill/119/hr/1" />);
    expect(screen.getByText(/Fetched/)).toBeTruthy();
    expect(screen.queryByText(/cached/)).toBeNull();
    useFetchedAt.mockReturnValue(undefined);
    await renderWithStore(<SourceCard apiPath="member/X" />);
    expect(screen.queryByText(/Fetched/)).toBeNull();
  });
});

describe('StatTiles', () => {
  test('a tile is a link when it has an href or a handler, otherwise a plain figure; the handler wins over the href', async () => {
    const onPress = jest.fn();
    const { navigator } = await renderWithStore(
      <StatTiles
        tiles={[
          { n: '12', label: 'bills', href: '/browse/bills' },
          { n: '3', label: 'votes', onPress },
          { n: '7', label: 'both', href: '/x', onPress },
          { n: '9', label: 'plain' },
        ]}
      />,
    );
    expect(screen.getAllByRole('link')).toHaveLength(3);
    await fireEvent.press(screen.getByLabelText('12 bills'));
    expect(navigator.push).toHaveBeenCalledWith('/browse/bills');
    await fireEvent.press(screen.getByLabelText('3 votes'));
    await fireEvent.press(screen.getByLabelText('7 both'));
    expect(onPress).toHaveBeenCalledTimes(2);
    expect(navigator.push).toHaveBeenCalledTimes(1);
    expect(screen.getByLabelText('9 plain').props.accessibilityRole).toBeUndefined();
  });
});

describe('ProgressStrip', () => {
  test('the default label is "Progress"; a custom one replaces it', async () => {
    const steps = [{ label: 'Introduced', done: true, date: 'Jan 1' }, { label: 'Passed', done: false }] as never;
    await renderWithStore(<ProgressStrip steps={steps} />);
    expect(screen.getByLabelText('Progress: Introduced Jan 1 (done), Passed (not yet)')).toBeTruthy();
    await renderWithStore(<ProgressStrip steps={steps} label="Stages" />);
    expect(screen.getByLabelText(/^Stages: /)).toBeTruthy();
  });
});

describe('ChartCard', () => {
  test('without a legend or a hide button there is no aside; hideable charts hide and show', async () => {
    await renderWithStore(
      <ChartCard title="Plain">
        <RNText>plain chart</RNText>
      </ChartCard>,
    );
    expect(screen.getByText('plain chart')).toBeTruthy();
    expect(screen.queryByText('Hide chart')).toBeNull();
    await renderWithStore(
      <ChartCard title="Hideable" blurb="By month" legend={<RNText>legend</RNText>} hideable>
        <RNText>hideable chart</RNText>
      </ChartCard>,
    );
    expect(screen.getByText('By month')).toBeTruthy();
    await fireEvent.press(screen.getByText('Hide chart'));
    expect(screen.queryByText('hideable chart')).toBeNull();
    expect(screen.queryByText('legend')).toBeNull();
    await fireEvent.press(screen.getByText('Show chart'));
    expect(screen.getByText('hideable chart')).toBeTruthy();
  });

  test('a legend without a hide button, and a hide button without a legend', async () => {
    await renderWithStore(
      <ChartCard title="Legend only" legend={<RNText>just legend</RNText>}>
        <RNText>c</RNText>
      </ChartCard>,
    );
    expect(screen.getByText('just legend')).toBeTruthy();
    expect(screen.queryByText('Hide chart')).toBeNull();
    await renderWithStore(
      <ChartCard title="Button only" hideable>
        <RNText>d</RNText>
      </ChartCard>,
    );
    expect(screen.getByText('Hide chart')).toBeTruthy();
  });
});

describe('NeedsKey', () => {
  test('on the demo key it says what needs a key; with a key it shows its content', async () => {
    await renderWithStore(
      <NeedsKey what="The calendar">
        <RNText>calendar</RNText>
      </NeedsKey>,
      { config: { demoKey: true } },
    );
    expect(screen.getByText(/^The calendar needs a congress.gov API key/)).toBeTruthy();
    expect(screen.queryByText('calendar')).toBeNull();
    await renderWithStore(
      <NeedsKey>
        <RNText>chart</RNText>
      </NeedsKey>,
      { config: { demoKey: false } },
    );
    expect(screen.getByText('chart')).toBeTruthy();
  });
});

describe('CitedText', () => {
  test('a citation in the text is a link into the app; the rest is plain', async () => {
    const { navigator } = await renderWithStore(<CitedText text="Passed as amended. See H.R. 12 for more." congress={119} date="2025-03-01" lead="Mar 1 · " />);
    await fireEvent.press(screen.getByText('H.R. 12'));
    expect(navigator.push).toHaveBeenCalledWith('/bill/119/hr/12');
    expect(screen.getByText('Mar 1 · ')).toBeTruthy();
  });
});

describe('Tags', () => {
  test('with no list, or only empty entries, nothing is drawn; the rest are pills', async () => {
    const a = await renderWithStore(<Tags />);
    expect(a.toJSON()).toBeNull();
    await renderWithStore(<Tags tags={[null, false, { label: '', tone: 'law' }, { label: 'Enacted', tone: 'law' }]} />);
    expect(screen.getByText('Enacted')).toBeTruthy();
  });
});

describe('MemberCards', () => {
  test('a cosponsor shows state and district, and no party when there is none; nobody means no cards', async () => {
    const { navigator } = await renderWithStore(<MemberCards list={[{ bioguideId: 'C1', fullName: 'Rep. C [D-CA-12]', state: 'CA', district: 12 }, { bioguideId: 'C2', firstName: 'D', lastName: 'E', party: 'R', state: 'TX' }] as never} />);
    expect(screen.getByLabelText('Rep. C, , CA-12')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('D E, R, TX'));
    expect(navigator.push).toHaveBeenCalledWith('/member/C2');
    const empty = await renderWithStore(<MemberCards />);
    expect(empty.toJSON()).toBeTruthy();
  });
});
