import { afterEach, describe, expect, jest, test } from '@jest/globals';
import { act, renderWithStore, screen, waitFor } from '@congress/test-utils/native';
import { stubFetch, type FetchStub } from '@congress/test-utils/fetchStub';
import { fingerprintPending } from '@congress/test-utils/fixtures/fingerprint';
import { currentCongress } from '@congress/core/format';
import { FingerprintScreen } from './FingerprintScreen';

// Its own file: the fingerprint view keeps a loaded Congress in memory for the whole module, so the current Congress must not have been loaded yet.
jest.mock('~/charts', () => require('@congress/test-utils/fixtures/mobile-stubs').stubCharts(jest.requireActual('~/charts')));

let stub: FetchStub;
afterEach(() => {
  stub?.restore();
  jest.useRealTimers();
});

const none = { party: '', state: '', chamber: '' } as const;

describe('FingerprintScreen while building', () => {
  test('the first build of the current Congress is cached for a day, a past one for 30 days', async () => {
    stub = stubFetch({ [`/api/fingerprint/${currentCongress()}`]: { status: 202, body: fingerprintPending({ done: 5, total: 50 }) }, '/api/fingerprint/109': { status: 202, body: fingerprintPending({ done: 5, total: 50 }) } });
    jest.useFakeTimers({ advanceTimers: true });
    const settle = () =>
      act(async () => {
        jest.advanceTimersByTime(100);
      });
    await renderWithStore(<FingerprintScreen {...{ congress: currentCongress(), scope: none, area: '', offset: 0 }} />);
    await settle();
    await waitFor(() => expect(screen.getByText(/cached on the server \(for a day\)/)).toBeTruthy());
    await renderWithStore(<FingerprintScreen {...{ congress: 109, scope: none, area: '', offset: 0 }} />);
    await settle();
    await waitFor(() => expect(screen.getByText(/cached on the server \(for 30 days\)/)).toBeTruthy());
  });

});
