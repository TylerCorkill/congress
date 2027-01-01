import { describe, expect, test } from '@jest/globals';
import { render, screen } from '@congress/test-utils/render';
import { ErrorBox, Notice } from './Notice';

describe('Notice', () => {
  test('an ordinary notice is a status, whatever its tone, with no colour of its own', () => {
    const { rerender } = render(<Notice>info</Notice>);
    for (const tone of [undefined, 'info', 'warning', 'success'] as const) {
      rerender(
        <Notice tone={tone} className="n">
          t
        </Notice>,
      );
      expect(screen.getByRole('status')).toHaveClass('border-line-strong', 'bg-surface', 'text-ink', 'n');
      expect(screen.queryByRole('alert')).toBeNull();
    }
  });
  test.each([
    ['urgent', <Notice key="u" urgent>bad</Notice>],
    ['the danger tone', <Notice key="d" tone="danger">bad</Notice>],
    ['an ErrorBox', <ErrorBox key="e">bad</ErrorBox>],
  ])('%s is exactly one alert, with no live region inside', (_name, el) => {
    const { container } = render(el);
    expect(screen.getAllByRole('alert')).toHaveLength(1);
    expect(screen.queryByRole('status')).toBeNull();
    expect(container.querySelectorAll('[role], [aria-live]')).toHaveLength(1);
    expect(screen.getByRole('alert')).toHaveTextContent('bad');
    expect(screen.getByRole('alert')).toHaveClass('text-ink', 'bg-surface');
  });
  test('a word too long for the box breaks, rather than widening the page', () => {
    render(<Notice>{'x'.repeat(300)}</Notice>);
    expect(screen.getByRole('status')).toHaveClass('wrap-anywhere');
  });
  test('urgent overrides the tone', () => {
    render(
      <Notice tone="danger" urgent={false}>
        calm
      </Notice>,
    );
    expect(screen.getByRole('status')).toHaveTextContent('calm');
    expect(screen.queryByRole('alert')).toBeNull();
  });
  test('the title is bold above the text, the action under it', () => {
    render(
      <Notice title="Heads up" action={<button type="button">Go</button>}>
        body
      </Notice>,
    );
    const box = screen.getByRole('status');
    expect([...box.children].map((c) => c.textContent)).toEqual(['Heads up', 'body', 'Go']);
    expect(screen.getByText('Heads up')).toHaveClass('font-bold');
  });
  test('a title alone draws no empty body', () => {
    render(<Notice title="Only a title" />);
    expect(screen.getByRole('status').children).toHaveLength(1);
  });
  test('ErrorBox takes a title and an action, left-aligned with room around it', () => {
    render(
      <ErrorBox title="Could not load" action={<button type="button">Try again</button>}>
        Failed
      </ErrorBox>,
    );
    const box = screen.getByRole('alert');
    expect(box).toHaveClass('m-4', 'items-start');
    expect(box).toHaveTextContent('Could not loadFailedTry again');
    expect(box).not.toHaveTextContent('⚠');
  });
});
