import type { ReactElement } from 'react';
import { render, renderHook } from '@testing-library/react-native';
import { createTestEnv, type RenderOptions } from './storeWrapper';

// Native render helpers (@testing-library/react-native) inside a real store and a Navigator.
// Same shape as ./render. In RNTL 14 `render` and `renderHook` are async: await them.
//
//   const { store, navigator } = await renderWithStore(<Screen />);
//   const { result } = await renderHookWithStore(() => useThing());
export type { RenderOptions, StoreConfig, TestNavigator } from './storeWrapper';

export async function renderWithStore(ui: ReactElement, opts: RenderOptions = {}) {
  const { store, navigator, Wrapper } = createTestEnv(opts);
  return { store, navigator, ...(await render(ui, { wrapper: Wrapper })) };
}

export async function renderHookWithStore<Result, Props>(hook: (props: Props) => Result, opts: RenderOptions & { initialProps?: Props } = {}) {
  const { store, navigator, Wrapper } = createTestEnv(opts);
  return { store, navigator, ...(await renderHook(hook, { initialProps: opts.initialProps as Props, wrapper: Wrapper })) };
}

export * from '@testing-library/react-native';
