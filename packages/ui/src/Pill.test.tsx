import { describe, expect, test } from '@jest/globals';
import { render, screen } from '@congress/test-utils/render';
import { Pill } from './Pill';

describe('Pill (web)', () => {
  test('renders its text, and nothing without children', () => {
    const { container, rerender } = render(<Pill tone="law">Became law</Pill>);
    expect(screen.getByText('Became law')).toBeInTheDocument();
    rerender(<Pill />);
    expect(container).toBeEmptyDOMElement();
  });
});
