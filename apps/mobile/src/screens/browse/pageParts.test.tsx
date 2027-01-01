import { afterEach, describe, expect, jest, test } from '@jest/globals';
import { Dimensions, Text as RNText } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import { act, fireEvent, renderWithStore, screen } from '@congress/test-utils/native';
import { VoteBody } from '../votes/RollCallScreens';
import { GlanceFrame, HeroActions, History, linkGroups, LinksFrame, Main, PageEnd } from './pageParts';

const initial = Dimensions.get('window');
afterEach(async () => {
  await act(() => Dimensions.set({ window: initial }));
  jest.clearAllMocks();
});

describe('Main', () => {
  const props = { msg: 'Loading PN1…', notFound: 'Nomination not found.', children: (d: string) => <RNText>{d}</RNText> };

  test('the record draws alone', async () => {
    await renderWithStore(<Main {...props} q={{ data: 'the record', isLoading: false }} />);
    expect(screen.getByText('the record')).toBeTruthy();
    expect(screen.queryByRole('header')).toBeNull();
  });

  test('loading and not found have a heading named for the kind of record', async () => {
    await renderWithStore(<Main {...props} q={{ isLoading: true }} />);
    expect(screen.getByRole('header', { name: 'Nomination' })).toBeTruthy();
    expect(screen.getByText('Loading PN1…')).toBeTruthy();
    await renderWithStore(<Main {...props} title="PN1" q={{ isLoading: false }} />);
    expect(screen.getByRole('header', { name: 'PN1' })).toBeTruthy();
    expect(screen.getByText('Nomination not found.')).toBeTruthy();
    await renderWithStore(<Main {...props} notFound="Nothing." q={{ isLoading: false }} />);
    expect(screen.getByRole('header', { name: 'Record' })).toBeTruthy();
  });

  test('a failure offers to try again when it can', async () => {
    const refetch = jest.fn();
    await renderWithStore(<Main {...props} q={{ isLoading: false, error: new Error('down'), refetch }} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(refetch).toHaveBeenCalled();
    await renderWithStore(<Main {...props} q={{ isLoading: false, error: new Error('gone') }} />);
    expect(screen.getByText('gone')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
  });
});

describe('HeroActions', () => {
  test('opens the record on congress.gov; nothing without an address', async () => {
    await renderWithStore(<HeroActions site="https://www.congress.gov/x" />);
    await fireEvent.press(screen.getByRole('button', { name: 'Open on congress.gov' }));
    expect(WebBrowser.openBrowserAsync).toHaveBeenCalledWith('https://www.congress.gov/x');
    const none = await renderWithStore(<HeroActions site={null} />);
    expect(none.toJSON()).toBeNull();
  });
});

describe('GlanceFrame', () => {
  test('values one to a line, links in a row and plain values; nothing without facts', async () => {
    const { navigator } = await renderWithStore(
      <GlanceFrame
        facts={[
          { label: 'Committee', values: [{ text: 'Judiciary', href: '/committee/senate/ssju00' }, { text: 'Rules' }] },
          { label: 'Bills', links: [{ label: 'H.R. 1', href: '/bill/119/hr/1' }, { label: 'H.R. 2' }] },
          { label: 'Received', value: 'March 1, 2025' },
        ]}
      />,
    );
    expect(screen.getByText('Rules')).toBeTruthy();
    expect(screen.getByText('H.R. 2')).toBeTruthy();
    expect(screen.getByText('March 1, 2025')).toBeTruthy();
    await fireEvent.press(screen.getByRole('link', { name: 'Judiciary' }));
    await fireEvent.press(screen.getByRole('link', { name: 'H.R. 1' }));
    expect(navigator.push.mock.calls.map((c) => c[0])).toEqual(['/committee/senate/ssju00', '/bill/119/hr/1']);
    const none = await renderWithStore(<GlanceFrame facts={[]} />);
    expect(none.toJSON()).toBeNull();
  });
});

describe('LinksFrame', () => {
  test('a heading over each group that has something, and a line under a link', async () => {
    const { navigator } = await renderWithStore(
      <LinksFrame
        title="Related records"
        groups={[...linkGroups([{ section: 'Bills', items: [{ label: 'H.R. 1', href: '/bill/119/hr/1', sub: 'A bill' }] }, { section: 'Senate', items: [] }]), { items: [{ key: 'k', label: 'No page' }] }]}
      />,
    );
    expect(screen.getByRole('header', { name: 'Bills' })).toBeTruthy();
    expect(screen.queryByText('Senate')).toBeNull();
    expect(screen.getByText('A bill')).toBeTruthy();
    expect(screen.getByText('No page')).toBeTruthy();
    await fireEvent.press(screen.getByRole('link', { name: 'H.R. 1' }));
    expect(navigator.push).toHaveBeenCalledWith('/bill/119/hr/1', undefined);
    const none = await renderWithStore(<LinksFrame title="T" groups={[{ items: [] }]} />);
    expect(none.toJSON()).toBeNull();
  });
});

describe('History', () => {
  const history = [
    { key: 'a', date: 'Mar 1', isoDate: '2025-03-01', text: 'The Senate passed H.R. 1.', official: 'Passed H.R. 1.', vote: { label: 'Senate vote 274', href: '/vote/senate/119/1/274' } },
    { key: 'b', date: 'Feb 1', text: 'Referred.' },
  ];
  const props = { title: 'What happened', congress: 119, history, onRetry: jest.fn() };

  test('sentences with the vote and the official text; links found by name', async () => {
    const { navigator } = await renderWithStore(<History {...props} state={{ loading: false }} />);
    expect(screen.getByRole('header', { name: 'What happened' })).toBeTruthy();
    expect(screen.getAllByRole('link', { name: 'H.R. 1' })).toHaveLength(2);
    await fireEvent.press(screen.getByRole('link', { name: 'Senate\u00a0vote\u00a0274' }));
    expect(navigator.push).toHaveBeenCalledWith('/vote/senate/119/1/274', undefined);
  });

  test('loading, failed with a retry, and nothing to say', async () => {
    await renderWithStore(<History {...props} state={{ loading: true }} />);
    expect(screen.getByText('Loading what happened')).toBeTruthy();
    await renderWithStore(<History {...props} state={{ loading: false, error: new Error('down') }} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(props.onRetry).toHaveBeenCalled();
    const none = await renderWithStore(<History {...props} history={[]} state={{ loading: false }} />);
    expect(none.toJSON()).toBeNull();
  });
});

describe('PageEnd', () => {
  test('the way to the rest of its kind, then the source', async () => {
    const { navigator } = await renderWithStore(<PageEnd more={{ label: 'All nominations', href: '/browse/nomination' }} apiPath="nomination/119/1" />);
    await fireEvent.press(screen.getByRole('link', { name: 'All nominations' }));
    expect(navigator.push).toHaveBeenCalledWith('/browse/nomination', undefined);
    expect(screen.getByText('api.congress.gov/v3/nomination/119/1')).toBeTruthy();
  });
});

describe('Main after a refresh that failed', () => {
  test('keeps the record, says so and offers to try again', async () => {
    const refetch = jest.fn();
    await renderWithStore(
      <Main msg="m" notFound="Nope" q={{ data: 'the record', isLoading: false, error: new Error('Upstream is down'), refetch }}>
        {(d) => (
          <VoteBody>
            <RNText>{d}</RNText>
          </VoteBody>
        )}
      </Main>,
    );
    expect(screen.getByText('the record')).toBeTruthy();
    expect(screen.getByText('Couldn’t refresh')).toBeTruthy();
    expect(screen.getByText('Upstream is down')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(refetch).toHaveBeenCalled();
  });
});
