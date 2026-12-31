// Shared Next.js mocks for the web app's tests (loaded by jest.config.cjs after the jsdom preset's setup).
// Override per test with jest.mocked(useRouter).mockReturnValue(...) or jest.spyOn.
import { jest } from '@jest/globals';
import type { AnchorHTMLAttributes, FormHTMLAttributes, ImgHTMLAttributes, ReactNode } from 'react';

jest.mock('next/navigation', () => {
  const router = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), forward: jest.fn(), refresh: jest.fn(), prefetch: jest.fn() };
  return {
    useRouter: jest.fn(() => router),
    usePathname: jest.fn(() => '/'),
    useSearchParams: jest.fn(() => new URLSearchParams()),
    useParams: jest.fn(() => ({})),
    notFound: jest.fn(() => {
      throw new Error('NEXT_NOT_FOUND');
    }),
    redirect: jest.fn((to: string) => {
      throw new Error(`NEXT_REDIRECT:${to}`);
    }),
  };
});

jest.mock('next/link', () => {
  const React = jest.requireActual<typeof import('react')>('react');
  type LinkProps = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href'> & { href: string | { pathname?: string }; children?: ReactNode; prefetch?: boolean; scroll?: boolean; replace?: boolean };
  // next/link's own props (prefetch, scroll, replace) aren't anchor attributes: drop them.
  const Link = ({ href, children, ...rest }: LinkProps) => {
    const anchor: Record<string, unknown> = { ...rest };
    for (const own of ['prefetch', 'scroll', 'replace']) delete anchor[own];
    return React.createElement('a', { href: typeof href === 'string' ? href : (href.pathname ?? ''), ...anchor }, children);
  };
  return { __esModule: true, default: Link };
});

jest.mock('next/form', () => {
  const React = jest.requireActual<typeof import('react')>('react');
  const Form = ({ children, ...rest }: FormHTMLAttributes<HTMLFormElement> & { children?: ReactNode }) => React.createElement('form', rest, children);
  return { __esModule: true, default: Form };
});

// A stand-in for the injected <script>: fireEvent.load(it) runs onReady, fireEvent.error(it) onError.
jest.mock('next/script', () => {
  const React = jest.requireActual<typeof import('react')>('react');
  const Script = ({ src, strategy, onReady, ...rest }: ImgHTMLAttributes<HTMLImageElement> & { strategy?: string; onReady?: () => void }) =>
    React.createElement('img', { ...rest, alt: '', 'data-testid': 'next-script', 'data-src': src, 'data-strategy': strategy, onLoad: () => onReady?.() });
  return { __esModule: true, default: Script };
});

jest.mock('next/font/google', () => {
  const font = () => ({ className: 'font-mock', variable: '--font-mock', style: { fontFamily: 'mock' } });
  return { Public_Sans: font, Source_Serif_4: font, Geist: font, Geist_Mono: font };
});

jest.mock('next/server', () => ({ connection: jest.fn(async () => {}) }));

// jsdom has no PointerEvent: without one, fireEvent.pointerMove drops clientX/clientY (the charts' tooltips read them).
if (typeof window.PointerEvent === 'undefined') {
  class PointerEventPolyfill extends MouseEvent {
    pointerId: number;
    pointerType: string;
    constructor(type: string, init: PointerEventInit = {}) {
      super(type, init);
      this.pointerId = init.pointerId ?? 0;
      this.pointerType = init.pointerType ?? 'mouse';
    }
  }
  Object.defineProperty(window, 'PointerEvent', { configurable: true, writable: true, value: PointerEventPolyfill });
}

// jsdom can't navigate: swallow link clicks (after React's handlers ran) so they don't log "Not implemented: navigation".
document.addEventListener('click', (e) => {
  if ((e.target as Element | null)?.closest?.('a[href]')) e.preventDefault();
});
