import { afterEach, describe, expect, test } from '@jest/globals';
import { useRouter } from 'next/navigation';
import { render } from '@congress/test-utils/render';
import { LegacyHashRedirect } from './LegacyHashRedirect';

const useTestRouter = () => useRouter() as unknown as { replace: jest.Mock };

describe('LegacyHashRedirect', () => {
  afterEach(() => {
    window.location.hash = '';
    useTestRouter().replace.mockClear();
  });

  test('replaces an old hash route with its real path', () => {
    window.location.hash = '#/bill/119/hr/1';
    render(<LegacyHashRedirect />);
    expect(useTestRouter().replace).toHaveBeenCalledWith('/bill/119/hr/1');
  });

  test('does nothing without a legacy hash', () => {
    window.location.hash = '';
    const { container } = render(<LegacyHashRedirect />);
    expect(container).toBeEmptyDOMElement();
    expect(useTestRouter().replace).not.toHaveBeenCalled();
  });
});
