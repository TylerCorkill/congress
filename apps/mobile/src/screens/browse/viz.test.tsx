import { afterEach, describe, expect, jest, test } from '@jest/globals';
import { fireEvent, renderWithStore, screen } from '@congress/test-utils/native';
import * as vizHooks from '@congress/core/browse/viz';
import { COLLECTION_VIZ } from './viz';

jest.mock('~/charts', () => require('@congress/test-utils/fixtures/mobile-stubs').stubCharts(jest.requireActual('~/charts')));
// Each view-model hook is the real one unless a test hands it a state to draw.
jest.mock('@congress/core/browse/viz', () => {
  const actual = jest.requireActual<typeof import('@congress/core/browse/viz')>('@congress/core/browse/viz');
  return {
    ...actual,
    useHouseVotesViz: jest.fn(actual.useHouseVotesViz),
    useNominationPipeline: jest.fn(actual.useNominationPipeline),
    useNominationMargins: jest.fn(actual.useNominationMargins),
    useMeetingsViz: jest.fn(actual.useMeetingsViz),
    useRecordViz: jest.fn(actual.useRecordViz),
  };
});

const hook = (name: keyof typeof vizHooks) => vizHooks[name] as unknown as jest.Mock;
afterEach(() => {
  jest.clearAllMocks();
});

const props = { congress: 119, sub: '', total: 10, items: [], details: new Map(), showItems: jest.fn(), clearSignal: 0 };
const render = (key: string, over: object = {}) => {
  const Viz = COLLECTION_VIZ[key];
  return renderWithStore(<Viz {...props} {...over} />);
};

describe('House roll-call map', () => {
  const state = (over: object = {}) => ({ title: 'Party-line map', blurb: 'Each vote a dot', status: '', canMapAll: false, mapping: false, mapLabel: 'Map every vote', mapAll: jest.fn(), demoKey: false, points: [{ href: '/house-vote/119/1/5' }], label: 'Votes', ...over });

  test('a status line shows only when there is one', async () => {
    hook('useHouseVotesViz').mockReturnValue(state({ status: '12 of 40 mapped' }));
    await render('house-votes');
    expect(screen.getByText('12 of 40 mapped')).toBeTruthy();
    hook('useHouseVotesViz').mockReturnValue(state());
    await render('house-votes');
    expect(screen.queryByText('12 of 40 mapped')).toBeNull();
  });

  test('"Map every vote" runs the mapping and is disabled while it runs; a dot opens its vote', async () => {
    const mapAll = jest.fn();
    hook('useHouseVotesViz').mockReturnValue(state({ canMapAll: true, mapAll }));
    const { navigator } = await render('house-votes');
    await fireEvent.press(screen.getByText('Map every vote'));
    expect(mapAll).toHaveBeenCalledTimes(1);
    await fireEvent.press(screen.getByTestId('chart:PartyMap'));
    expect(navigator.push).toHaveBeenCalledWith('/house-vote/119/1/5');
    hook('useHouseVotesViz').mockReturnValue(state({ canMapAll: true, mapAll, mapping: true }));
    await render('house-votes');
    expect(screen.getByRole('button', { name: 'Map every vote' }).props.accessibilityState?.disabled).toBe(true);
  });

  test('on the demo key the map is replaced by a key notice', async () => {
    hook('useHouseVotesViz').mockReturnValue(state({ demoKey: true }));
    await render('house-votes');
    expect(screen.queryByTestId('chart:PartyMap')).toBeNull();
    expect(screen.getByText(/needs a congress.gov API key/)).toBeTruthy();
  });
});

describe('nominations by stage', () => {
  const bar = (label: string, over: object = {}) => ({ id: label, label, value: 3, disabled: false, ...over });
  const table = () => ({ caption: 'Nominations by where they stand', columns: ['Stage'], rows: [['pending']] });
  const pipeline = (over: object = {}) => ({
    q: { loading: false, error: null },
    title: 'Where they stand',
    blurb: '',
    legend: '6 nominations',
    loadingMsg: 'Loading 6 nominations…',
    splits: [['all', 'All'], ['civ', 'Civilian']],
    split: 'all',
    setSplit: jest.fn(),
    bars: [bar('pending'), bar('confirmed'), bar('empty', { value: 0, disabled: true })],
    table,
    empty: '',
    retry: jest.fn(),
    picked: null,
    pick: jest.fn(),
    ...over,
  });
  // the margins chart below needs its own state
  const margins = () => ({ loading: false, error: null, votes: [], count: '2 votes', summary: '', missing: '', retrying: false, start: 0, end: 1, title: 'Margins', blurb: '', empty: 'No Senate votes yet.' });

  test('while loading it says how many are coming; a failure shows the error', async () => {
    hook('useNominationMargins').mockReturnValue(margins());
    hook('useNominationPipeline').mockReturnValue(pipeline({ q: { loading: true, error: null } }));
    await render('nominations');
    expect(screen.getByText('Loading 6 nominations…')).toBeTruthy();
    hook('useNominationPipeline').mockReturnValue(pipeline({ q: { loading: false, error: new Error('Pipeline down') } }));
    await render('nominations');
    expect(screen.getByText(/Pipeline down/)).toBeTruthy();
  });

  test('up to three groupings are a segmented control; more are a select', async () => {
    hook('useNominationMargins').mockReturnValue(margins());
    const setSplit = jest.fn();
    hook('useNominationPipeline').mockReturnValue(pipeline({ setSplit }));
    await render('nominations');
    await fireEvent.press(screen.getByRole('radio', { name: 'Civilian' }));
    expect(setSplit).toHaveBeenCalledWith('civ');
    hook('useNominationPipeline').mockReturnValue(pipeline({ setSplit, splits: [['all', 'All'], ['a', 'A'], ['b', 'B'], ['c', 'C']] }));
    await render('nominations');
    expect(screen.queryByRole('radio')).toBeNull();
    expect(screen.getByRole('combobox', { name: /Group nominations by/ })).toBeTruthy();
  });

  test('a stage is chosen and chosen again to clear it; one with nothing in it is plain; the table opens', async () => {
    hook('useNominationMargins').mockReturnValue(margins());
    const pick = jest.fn();
    hook('useNominationPipeline').mockReturnValue(pipeline({ pick, bars: [bar('pending', { note: 'median 12 days waiting' }), bar('empty', { value: 0, disabled: true })] }));
    await render('nominations');
    await fireEvent.press(screen.getByRole('togglebutton', { name: 'pending, 3, median 12 days waiting' }));
    expect(pick).toHaveBeenLastCalledWith('pending');
    expect(screen.getAllByRole('togglebutton')).toHaveLength(1);
    await fireEvent.press(screen.getByRole('button', { name: 'View as table' }));
    expect(screen.getByLabelText('Nominations by where they stand')).toBeTruthy();
  });

  test('the chosen stage reports it, and pressing it again picks it once more to clear', async () => {
    hook('useNominationMargins').mockReturnValue(margins());
    const pick = jest.fn();
    hook('useNominationPipeline').mockReturnValue(pipeline({ pick, picked: 'pending' }));
    await render('nominations');
    const chosen = screen.getByRole('togglebutton', { name: 'pending, 3' });
    expect(chosen.props.accessibilityState).toMatchObject({ checked: true });
    await fireEvent.press(chosen);
    expect(pick).toHaveBeenLastCalledWith('pending');
  });

  test('a failed load offers "Try again"; an empty Congress says so', async () => {
    hook('useNominationMargins').mockReturnValue(margins());
    const retry = jest.fn();
    hook('useNominationPipeline').mockReturnValue(pipeline({ retry, q: { loading: false, error: new Error('Pipeline down') } }));
    await render('nominations');
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(retry).toHaveBeenCalled();
    hook('useNominationPipeline').mockReturnValue(pipeline({ empty: 'No nominations in this Congress yet.' }));
    await render('nominations');
    expect(screen.getByText('No nominations in this Congress yet.')).toBeTruthy();
    expect(screen.queryByText('6 nominations')).toBeNull();
  });
});

describe('a chart section', () => {
  const issues = { title: 'Pages per issue', blurb: 'How long each ran.', list: [{ href: '/record/170/5' }], bars: [{}] };

  test('"Hide chart" keeps the heading and note, and "Show chart" brings the chart back', async () => {
    hook('useRecordViz').mockReturnValue(issues);
    await render('daily-record');
    await fireEvent.press(screen.getByRole('button', { name: 'Hide chart' }));
    expect(screen.queryByTestId('chart:RecordChart')).toBeNull();
    expect(screen.getByRole('header', { name: 'Pages per issue' })).toBeTruthy();
    expect(screen.getByText('How long each ran.')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Show chart' }));
    expect(screen.getByTestId('chart:RecordChart')).toBeTruthy();
  });

  test('the status text goes with the chart', async () => {
    hook('useMeetingsViz').mockReturnValue({ demoKey: false, title: 'Calendar', blurb: '', count: '3 meetings', canFill: false, upcoming: [], strips: [{}], picked: null });
    await render('meetings');
    expect(screen.getByText('3 meetings')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Hide chart' }));
    expect(screen.queryByText('3 meetings')).toBeNull();
  });

  test('on the demo key the stages keep their heading and load nothing', async () => {
    hook('useNominationMargins').mockReturnValue({ loading: false, error: null, votes: [], count: '2 votes', summary: '', missing: '', retrying: false, start: 0, end: 1, title: 'Margins', blurb: '', empty: 'No Senate votes yet.' });
    const Viz = COLLECTION_VIZ.nominations;
    await renderWithStore(<Viz {...props} />, { config: { demoKey: true } });
    expect(screen.getByRole('header', { name: vizHooks.NOMINATION_PIPELINE.title })).toBeTruthy();
    expect(screen.getByText(/needs a congress.gov API key/)).toBeTruthy();
    expect(hook('useNominationPipeline')).not.toHaveBeenCalled();
  });
});

describe('Senate vote margins', () => {
  const pipeline = { q: { loading: false, error: null }, title: 'Stages', blurb: '', legend: '', loadingMsg: '', splits: [['all', 'All']], split: 'all', setSplit: jest.fn(), bars: [], table: () => ({ caption: '', columns: [], rows: [] }), empty: '', picked: null, pick: jest.fn() };
  const margins = (over: object = {}) => ({ loading: false, error: null, votes: [], count: '2 votes', summary: '', missing: '', retrying: false, start: 0, end: 1, title: 'Margins', blurb: '', empty: 'No Senate votes yet.', ...over });
  const votes = [{ href: '/vote/senate/119/1/5' }, { href: '/vote/senate/119/1/6' }];

  test('no votes: its empty note, or the error when the votes failed to load', async () => {
    hook('useNominationPipeline').mockReturnValue(pipeline);
    hook('useNominationMargins').mockReturnValue(margins());
    await render('nominations');
    expect(screen.getByText('No Senate votes yet.')).toBeTruthy();
    hook('useNominationMargins').mockReturnValue(margins({ error: new Error('Votes down') }));
    await render('nominations');
    expect(screen.getByText(/Votes down/)).toBeTruthy();
    hook('useNominationMargins').mockReturnValue(margins({ loading: true }));
    await render('nominations');
    expect(screen.getByText('Loading Senate votes…')).toBeTruthy();
  });

  test('the summary line and the count; a mark opens its vote', async () => {
    hook('useNominationPipeline').mockReturnValue(pipeline);
    hook('useNominationMargins').mockReturnValue(margins({ votes, summary: 'The summary.' }));
    const { navigator } = await render('nominations');
    expect(screen.getByText('The summary.')).toBeTruthy();
    expect(screen.getByText('2 votes')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('chart:MarginsChart'));
    expect(navigator.push).toHaveBeenCalledWith(expect.stringMatching(/^\/vote\/senate\/119\/1\/[56]$/));
  });

  test('one session missing: the line and "Try again" over the chart, or alone with no votes', async () => {
    const retry = jest.fn();
    const missing = 'Votes from the first session didn’t load.';
    hook('useNominationPipeline').mockReturnValue(pipeline);
    hook('useNominationMargins').mockReturnValue(margins({ votes, missing, retry }));
    await render('nominations');
    expect(screen.getByText(missing)).toBeTruthy();
    expect(screen.getByTestId('chart:MarginsChart')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(retry).toHaveBeenCalled();
    hook('useNominationMargins').mockReturnValue(margins({ missing }));
    await render('nominations');
    expect(screen.getByText(missing)).toBeTruthy();
    expect(screen.queryByText('No Senate votes yet.')).toBeNull();
  });
});

describe('chart loading failures', () => {
  test('the margins chart and the calendar fill offer "Try again"', async () => {
    const retry = jest.fn();
    hook('useNominationPipeline').mockReturnValue({ q: { loading: true, error: null }, title: 'Stages', blurb: '', legend: '', loadingMsg: 'Loading…', empty: '' });
    hook('useNominationMargins').mockReturnValue({ loading: false, error: new Error('Votes down'), retry, votes: [], count: '2 votes', summary: '', missing: '', retrying: false, start: 0, end: 1, title: 'Margins', blurb: '', empty: '' });
    await render('nominations');
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(retry).toHaveBeenCalled();

    const fillIn = jest.fn();
    hook('useMeetingsViz').mockReturnValue({ demoKey: false, title: 'Calendar', blurb: '', count: '', canFill: true, fillIn, fillError: new Error('List down'), upcoming: [], strips: [{}], picked: null });
    await render('meetings');
    expect(screen.getByText('List down')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(fillIn).toHaveBeenCalled();
  });
});

describe('committee meetings calendar', () => {
  const meeting = (over: object = {}) => ({ date: '2025-03-04T15:00:00Z', title: 'Markup', chamber: 'House', committees: 'Ways and Means', href: '/committee-meeting/119/house/1', ...over });
  const state = (over: object = {}) => ({
    demoKey: false,
    title: 'Meetings calendar',
    blurb: '',
    count: '3 meetings',
    canFill: false,
    filling: false,
    fillIn: jest.fn(),
    fillHint: 'Loads the rest',
    fillLabel: 'Load all meetings',
    upcoming: [],
    strips: [],
    start: 0,
    weeks: 10,
    today: '2025-03-01',
    setPicked: jest.fn(),
    picked: null,
    pickedTitle: '',
    pickedList: [],
    ...over,
  });

  test('on the demo key the calendar is replaced by a key notice', async () => {
    hook('useMeetingsViz').mockReturnValue(state({ demoKey: true }));
    await render('meetings');
    expect(screen.getByText(/needs a congress.gov API key/)).toBeTruthy();
    expect(screen.queryByText('3 meetings')).toBeNull();
  });

  test('before any details arrive it waits; "Load all meetings" runs the fill', async () => {
    const fillIn = jest.fn();
    hook('useMeetingsViz').mockReturnValue(state({ canFill: true, fillIn }));
    await render('meetings');
    expect(screen.getByText('Waiting for meeting details…')).toBeTruthy();
    await fireEvent.press(screen.getByText('Load all meetings'));
    expect(fillIn).toHaveBeenCalledTimes(1);
  });

  test('upcoming meetings: a status other than scheduled is tagged, a scheduled one is not', async () => {
    hook('useMeetingsViz').mockReturnValue(state({ strips: [{}], upcoming: [meeting({ status: 'Postponed' }), meeting({ title: 'Hearing', href: '/committee-meeting/119/house/2', status: 'Scheduled' })] }));
    await render('meetings');
    expect(screen.getByText('Coming up')).toBeTruthy();
    expect(screen.getAllByText('Postponed')).toHaveLength(1);
    expect(screen.getByText('Hearing')).toBeTruthy();
    expect(screen.getByTestId('chart:CalendarHeatmap')).toBeTruthy();
  });

  test('a picked day lists its meetings under its title', async () => {
    hook('useMeetingsViz').mockReturnValue(state({ strips: [{}], picked: { t: 1 }, pickedTitle: 'Tuesday, Mar 4', pickedList: [meeting(), meeting({ title: 'Second', href: '/committee-meeting/119/house/9' })] }));
    const { navigator } = await render('meetings');
    expect(screen.getByText('Tuesday, Mar 4')).toBeTruthy();
    await fireEvent.press(screen.getByText('Second'));
    expect(navigator.push).toHaveBeenCalledWith('/committee-meeting/119/house/9');
  });
});

describe('Congressional Record issues', () => {
  test('while the issues load it waits; with issues the bars open an issue', async () => {
    hook('useRecordViz').mockReturnValue({ title: 'Issues', blurb: '', list: [], bars: [] });
    await render('daily-record');
    expect(screen.getByText('Loading issues…')).toBeTruthy();
    hook('useRecordViz').mockReturnValue({ title: 'Issues', blurb: '', list: [{ href: '/record/170/5' }], bars: [{}] });
    const { navigator } = await render('daily-record');
    await fireEvent.press(screen.getByTestId('chart:RecordChart'));
    expect(navigator.push).toHaveBeenCalledWith('/record/170/5');
  });
});
