import { describe, expect, test } from '@jest/globals';
import { renderHook, waitFor } from '@testing-library/react';
import { useDocumentTitle } from './useDocumentTitle';

const routes = (name: string) => {
  const el = document.createElement('title');
  el.textContent = name;
  document.head.prepend(el);
  return el;
};

describe('useDocumentTitle', () => {
  test("names the tab, keeps its name ahead of the route's, and gives it back", async () => {
    const first = routes('Member A000375');
    const { rerender, unmount } = renderHook((title) => useDocumentTitle(title), { initialProps: 'Jodey' });
    expect(document.title).toBe('Jodey');
    // Next puts the route's title back ahead of it
    const again = routes('Member A000375');
    await waitFor(() => expect(document.title).toBe('Jodey'));
    rerender('Jodey C. Arrington');
    expect(document.title).toBe('Jodey C. Arrington');
    unmount();
    expect(document.title).toBe('Member A000375');
    first.remove();
    again.remove();
  });
});
