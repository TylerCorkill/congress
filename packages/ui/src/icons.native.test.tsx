import { describe, expect, test } from '@jest/globals';
import { render, screen } from '@congress/test-utils/native';
import { Check, ChevronDown, Close } from './icons.native';

describe('icons', () => {
  test.each([
    ['ChevronDown', ChevronDown],
    ['Check', Check],
    ['Close', Close],
  ] as const)('%s is decorative, in the given colour and default size', async (_name, Icon) => {
    await render(<Icon color="#123456" />);
    const root = screen.toJSON() as { props: Record<string, unknown> };
    expect(root.props.accessibilityElementsHidden).toBe(true);
    expect(root.props.importantForAccessibility).toBe('no-hide-descendants');
    expect(root.props.style).toMatchObject({ width: 16, height: 16 });
    expect(JSON.stringify(root)).toContain('#123456');
  });

  test('size scales the box', async () => {
    await render(<ChevronDown color="red" size={24} />);
    expect((screen.toJSON() as unknown as { props: { style: object } }).props.style).toMatchObject({ width: 24, height: 24 });
  });

  test('Check takes a stroke width', async () => {
    await render(<Check color="red" strokeWidth={3} />);
    expect(JSON.stringify(screen.toJSON())).toContain('"borderRightWidth":3');
  });
});
