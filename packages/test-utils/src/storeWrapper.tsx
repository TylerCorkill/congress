import { jest } from '@jest/globals';
import type { ReactNode } from 'react';
import { Provider } from 'react-redux';
import { makeStore, type AppStore } from '@congress/core/store';
import { TrackProvider, type Track } from '@congress/core/analytics';
import { NavigatorProvider, type Navigator } from '@congress/core/nav';

// The pieces both render helpers (web and native) share: a real store and a Navigator whose
// push/replace are jest.fn()s, as is the tracker (@congress/core/analytics).

export type StoreConfig = Parameters<typeof makeStore>[0]['config'];

export type RenderOptions = {
  /** The preloaded `state.config` ({demoKey: true} for demo-mode paths). Default `{demoKey: false}`. */
  config?: StoreConfig;
  /** Use this navigator instead of a fresh jest.fn() pair. */
  navigator?: Navigator;
  /** Use this store instead of `makeStore({config})` (to share one across renders). */
  store?: AppStore;
};

export type TestNavigator = Navigator & { push: jest.Mock<Navigator['push']>; replace: jest.Mock<Navigator['replace']> };

export function createTestEnv(opts: RenderOptions = {}) {
  const store = opts.store ?? makeStore({ config: opts.config ?? { demoKey: false } });
  const navigator = (opts.navigator ?? { push: jest.fn(), replace: jest.fn() }) as TestNavigator;
  const track = jest.fn<Track>();
  const Wrapper = ({ children }: { children?: ReactNode }) => (
    <Provider store={store}>
      <TrackProvider track={track}>
        <NavigatorProvider navigator={navigator}>{children}</NavigatorProvider>
      </TrackProvider>
    </Provider>
  );
  return { store, navigator, track, Wrapper };
}
