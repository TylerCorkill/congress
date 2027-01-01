import { describe, expect, test } from '@jest/globals';
import userEvent from '@testing-library/user-event';
import { renderWithStore, screen } from '@congress/test-utils/render';
import * as vizHooks from '@congress/core/browse/viz';
import type { VizProps } from '@congress/core/browse/viz';
import { MeetingsViz } from './committees';
import { NominationsViz } from './nominations';

// A chart panel's buttons go once what they asked for is in: focus stays in the panel.

jest.mock('@congress/core/browse/viz', () => ({
  ...jest.requireActual<object>('@congress/core/browse/viz'),
  useMeetingsViz: jest.fn(),
  useNominationPipeline: jest.fn(),
  useNominationMargins: jest.fn(),
}));
jest.mock('../../charts/viz', () => ({ MarginsChart: () => <p>margins chart</p> }));

const set = (hook: unknown, value: unknown) => (hook as jest.Mock).mockReturnValue(value as never);
const focused = () => {
  expect(document.activeElement).not.toBe(document.body);
  return document.activeElement as HTMLElement;
};
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- one props object stands in for every chart's own item and detail types
const base: VizProps<any, any> = { congress: 119, sub: '', total: 3, items: [], details: new Map(), showItems: () => {}, clearSignal: 0 };
const press = (name: string) => userEvent.click(screen.getByRole('button', { name }));

describe('meetings', () => {
  const model = (over: object = {}) => ({
    demoKey: false, title: 'Meetings', blurb: 'b', count: '1 meeting', fillError: null, canFill: true, filling: false, fillLabel: 'Load the rest', fillHint: 'hint', fillIn: () => {},
    announce: '', pickedAnnounce: '', waiting: false, strips: [], none: 'No meetings.', upcoming: [], start: 0, weeks: 1, today: 0, ...over,
  });

  test.each([
    ['Load the rest', {}],
    ['Try again', { fillError: { message: 'down' } }],
  ])('after "%s", focus stays in the panel', async (name, over) => {
    set(vizHooks.useMeetingsViz, model(over));
    const view = renderWithStore(<MeetingsViz {...base} />);
    await press(name);
    set(vizHooks.useMeetingsViz, model({ canFill: false }));
    view.rerender(<MeetingsViz {...base} />);
    expect(focused()).toHaveTextContent('No meetings.');
  });
});

describe('nominations', () => {
  const pipeline = (over: object = {}) => ({ q: { loading: false }, title: 'Pipeline', blurb: 'b', empty: 'No nominations.', legend: '', loadingMsg: 'Loading nominations…', retry: () => {}, ...over });
  const margins = (over: object = {}) => ({ loading: false, error: undefined, votes: [], count: '', summary: '', missing: '', retrying: false, title: 'Margins', blurb: 'b', empty: 'No votes.', retry: () => {}, ...over });

  test('after the stages\' "Try again", focus stays in their panel', async () => {
    set(vizHooks.useNominationPipeline, pipeline({ q: { loading: false, error: 'down' } }));
    set(vizHooks.useNominationMargins, margins());
    const view = renderWithStore(<NominationsViz {...base} />, { config: { demoKey: false } });
    await press('Try again');
    set(vizHooks.useNominationPipeline, pipeline());
    view.rerender(<NominationsViz {...base} />);
    expect(focused()).toHaveTextContent('No nominations.');
  });

  test.each([
    ['failed votes', { error: 'down' }],
    ['some missing', { missing: '2 votes did not load.' }],
  ])('after the margins\' "Try again" (%s), focus stays in their panel', async (_, over) => {
    set(vizHooks.useNominationPipeline, pipeline());
    set(vizHooks.useNominationMargins, margins(over));
    const view = renderWithStore(<NominationsViz {...base} />, { config: { demoKey: false } });
    await press('Try again');
    set(vizHooks.useNominationMargins, margins());
    view.rerender(<NominationsViz {...base} />);
    expect(focused()).toHaveTextContent('No votes.');
  });
});
