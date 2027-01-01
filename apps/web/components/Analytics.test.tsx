import { afterEach, describe, expect, jest, test } from '@jest/globals';
import userEvent from '@testing-library/user-event';
import { createEvent, fireEvent, render, screen } from '@congress/test-utils/render';
import { TrackProvider, type Track } from '@congress/core/analytics';
import { Analytics } from './Analytics';
import { LinkButton } from '@congress/ui';

const tracker = () => ({ ready: jest.fn(), failed: jest.fn() });
const draw = (t = tracker()) => render(<Analytics websiteId="site-id" scriptUrl="https://stats.example/c.js" tracker={t} />);

afterEach(() => {
  delete window.umamiBeforeSend;
});

describe('Analytics', () => {
  test('loads the script after hydration with the privacy settings', () => {
    draw();
    const script = screen.getByTestId('next-script');
    expect(script).toHaveAttribute('data-src', 'https://stats.example/c.js');
    expect(script).toHaveAttribute('data-strategy', 'afterInteractive');
    expect(script).toHaveAttribute('data-website-id', 'site-id');
    expect(script).toHaveAttribute('data-exclude-search', 'true');
    expect(script).toHaveAttribute('data-exclude-hash', 'true');
    expect(script).toHaveAttribute('data-do-not-track', 'true');
    expect(script).toHaveAttribute('data-before-send', 'umamiBeforeSend');
  });

  test('defines the filter the script names, and keeps it across mounts', () => {
    draw().unmount();
    const filter = window.umamiBeforeSend;
    expect(filter).toBeInstanceOf(Function);
    draw();
    expect(window.umamiBeforeSend).toBe(filter);
  });

  test('tells the tracker when the script loads or fails', () => {
    const t = tracker();
    draw(t);
    fireEvent.load(screen.getByTestId('next-script'));
    expect(t.ready).toHaveBeenCalledTimes(1);
    expect(t.failed).not.toHaveBeenCalled();
    fireEvent.error(screen.getByTestId('next-script'));
    expect(t.failed).toHaveBeenCalledTimes(1);
  });
});

describe('outbound clicks', () => {
  const URL_WITH_SEARCH = 'https://www.congress.gov:8443/search?q=%7B%22search%22%3A%22secret%22%7D#top';

  function page() {
    const track = jest.fn<Track>();
    const view = render(
      <TrackProvider track={track}>
        <Analytics websiteId="site-id" scriptUrl="https://stats.example/c.js" tracker={tracker()} />
        <LinkButton href="https://www.congress.gov/bill/119th-congress/house-bill/1" target="_blank" rel="noopener">
          Open on congress.gov
        </LinkButton>
        <a href={URL_WITH_SEARCH} target="_blank" rel="noopener" onClick={(e) => e.stopPropagation()}>
          <span>search congress.gov</span>
        </a>
        <a href="/members">in app</a>
        <a href={`${window.location.origin}/votes`}>same host</a>
        <a href="mailto:someone@example.org">mail</a>
        <a href="tel:+12025550100">phone</a>
        <a href="http://[">broken</a>
        <svg>
          <a href="http://example.org/x">
            <text>drawn link</text>
          </a>
        </svg>
        <p>just text</p>
      </TrackProvider>,
    );
    return { track, user: userEvent.setup(), ...view };
  }

  const links = [
    ['a LinkButton', 'Open on congress.gov', 'www.congress.gov'],
    ['a plain link', 'search congress.gov', 'www.congress.gov'],
  ] as const;

  test.each(links)('click, Cmd and Ctrl click, middle click and Enter each count once on %s', async (_, text, host) => {
    const { track, user } = page();
    const target = screen.getByText(text);
    const once = async (act: () => Promise<void>) => {
      track.mockClear();
      await act();
      expect(track).toHaveBeenCalledWith('outbound', { host });
      expect(track).toHaveBeenCalledTimes(1);
    };
    await once(() => user.click(target));
    for (const key of ['Meta', 'Control', 'Shift']) {
      await once(async () => {
        await user.keyboard(`{${key}>}`);
        await user.click(target);
        await user.keyboard(`{/${key}}`);
      });
    }
    await once(() => user.pointer({ keys: '[MouseMiddle]', target }));
    await once(async () => {
      screen.getByRole('link', { name: text }).focus();
      await user.keyboard('{Enter}');
    });
  });

  test('a link inside an SVG sends its host', () => {
    const { track } = page();
    fireEvent.click(screen.getByText('drawn link'));
    expect(track).toHaveBeenCalledWith('outbound', { host: 'example.org' });
    expect(track).toHaveBeenCalledTimes(1);
  });

  test('other links, the right button and things that are not links send nothing', async () => {
    const { track, user } = page();
    for (const text of ['in app', 'same host', 'mail', 'phone', 'broken', 'just text']) await user.click(screen.getByText(text));
    await user.pointer({ keys: '[MouseRight]', target: screen.getByText('search congress.gov') });
    fireEvent.click(document);
    expect(track).not.toHaveBeenCalled();
  });

  test('it never cancels the click', () => {
    const { track } = page();
    const link = screen.getByText('search congress.gov');
    // Seen on the link itself, before jest.setup's own preventDefault on the document.
    let cancelled: boolean | undefined;
    link.addEventListener('click', (e) => (cancelled = e.defaultPrevented));
    const click = createEvent.click(link);
    fireEvent(link, click);
    expect(cancelled).toBe(false);
    expect(track).toHaveBeenCalledTimes(1);
  });

  test('unmounting removes the listener', () => {
    const { track, unmount } = page();
    const link = document.createElement('a');
    link.href = 'https://example.org/';
    document.body.appendChild(link);
    unmount();
    fireEvent.click(link);
    fireEvent(link, new MouseEvent('auxclick', { button: 1, bubbles: true }));
    expect(track).not.toHaveBeenCalled();
    link.remove();
  });
});
