import { afterEach, describe, expect, jest, test } from '@jest/globals';
import { useLocalSearchParams } from 'expo-router';
import { fireEvent, renderWithStore, screen } from '@congress/test-utils/native';
import { stubFetch, type FetchStub } from '@congress/test-utils/fetchStub';

// What a route file keys its screen on: a change of filter or page keeps the screen, as the
// web page does, so what is open on it stays.

jest.mock('~/charts', () => require('@congress/test-utils/fixtures/mobile-stubs').stubCharts(jest.requireActual('~/charts')));

const R = '../../app/(tabs)/(bills,members,votes,browse,search)';
const params = (p: Record<string, string>) => jest.mocked(useLocalSearchParams).mockReturnValue(p as never);

let stub: FetchStub;
afterEach(() => stub?.restore());

describe('route keys', () => {
  test('a collection: a page or filter change keeps the filter sheet and dims the old rows', async () => {
    stub = stubFetch({
      '/api/cg/nomination/119': { body: { nominations: [{ congress: 119, number: 1, citation: 'PN1', description: 'First page row' }], pagination: { count: 300, next: 'x' } } },
    });
    const Route = require(`${R}/browse/[key]`).default;
    params({ key: 'nominations', congress: '119' });
    const view = await renderWithStore(<Route />);
    expect(await screen.findByText(/First page row/)).toBeTruthy();
    await fireEvent.press(screen.getByTestId('filters-button'));
    const release = stub.hold();
    params({ key: 'nominations', congress: '119', offset: '20' });
    await view.rerender(<Route />);
    expect(screen.getByRole('button', { name: 'Done' })).toBeTruthy();
    expect(screen.getByText(/First page row/)).toBeTruthy();
    release();
  });

  test('search: another Congress keeps what was typed', async () => {
    stub = stubFetch({});
    const Route = require(`${R}/search`).default;
    params({ q: '' });
    const view = await renderWithStore(<Route />);
    const box = () => screen.getByLabelText('Bill number, words in a title, or a member');
    await fireEvent.changeText(box(), 'typed');
    params({ q: '', congress: '118' });
    await view.rerender(<Route />);
    expect(box().props.value).toBe('typed');
  });
});
