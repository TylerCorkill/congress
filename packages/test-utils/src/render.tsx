import type { ReactElement } from 'react';
import { render, renderHook, type RenderHookOptions, type RenderOptions as RTLRenderOptions } from '@testing-library/react';
import { createTestEnv, type RenderOptions } from './storeWrapper';

// Web render helpers (@testing-library/react) inside a real store, a Navigator and a
// jest.fn() tracker (`track`).
//
//   const { store, navigator, getByText } = renderWithStore(<Thing />, { config: { demoKey: true } });
//   await user.click(...); expect(navigator.push).toHaveBeenCalledWith('/bill/119/hr/1', undefined);
//   const { result, store, navigator } = renderHookWithStore(() => useBillsView(props));
export type { RenderOptions, StoreConfig, TestNavigator } from './storeWrapper';

export function renderWithStore(ui: ReactElement, opts: RenderOptions & { rtl?: Omit<RTLRenderOptions, 'wrapper'> } = {}) {
  const { store, navigator, track, Wrapper } = createTestEnv(opts);
  return { store, navigator, track, ...render(ui, { ...opts.rtl, wrapper: Wrapper }) };
}

export function renderHookWithStore<Result, Props>(
  hook: (props: Props) => Result,
  opts: RenderOptions & { initialProps?: Props; rtl?: Omit<RenderHookOptions<Props>, 'wrapper' | 'initialProps'> } = {},
) {
  const { store, navigator, track, Wrapper } = createTestEnv(opts);
  return { store, navigator, track, ...renderHook(hook, { ...opts.rtl, initialProps: opts.initialProps as Props, wrapper: Wrapper }) };
}

export * from '@testing-library/react';
