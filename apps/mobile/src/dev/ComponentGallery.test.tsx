import { describe, expect, jest, test } from '@jest/globals';
import { Dimensions, type ScaledSize } from 'react-native';
import { renderWithStore, screen } from '@congress/test-utils/native';
import { ComponentGallery } from './ComponentGallery';

// Two story modules with the shapes the gallery has to skip: only `render` stories (nothing to draw), and args that are
// DOM elements or nested deeper than it looks.
jest.mock('@congress/ui/stories/Avatar', () => {
  const React = require('react');
  return { __esModule: true, default: { title: 'Avatar', component: () => null, args: {} }, OnlyRender: { render: () => null }, Dom: { args: { x: React.createElement('div') } } };
});
jest.mock('@congress/ui/stories/Notice', () => {
  const deep = { a: { b: { c: { d: { e: { f: { g: { h: 1 } } } } } } } };
  return { __esModule: true, default: { title: 'Notice', component: () => null, args: {} }, Deep: { args: { deep } } };
});

describe('ComponentGallery', () => {
  test('draws every group, on a phone', async () => {
    await renderWithStore(<ComponentGallery />);
    for (const title of ['Tabs', 'Select', 'Button']) expect(screen.getAllByText(new RegExp(`^${title}`)).length).toBeGreaterThan(0);
    expect(screen.getByText(/on a phone/)).toBeTruthy();
  });

  test('on a wide screen', async () => {
    const spy = jest.spyOn(Dimensions, 'get').mockReturnValue({ width: 1024, height: 768, scale: 2, fontScale: 1 } as ScaledSize);
    await renderWithStore(<ComponentGallery />);
    expect(screen.getByText(/on a wide screen/)).toBeTruthy();
    spy.mockRestore();
  });

  test('?only keeps the groups whose title starts with one of the names', async () => {
    await renderWithStore(<ComponentGallery only={['tabs']} />);
    expect(screen.getAllByText(/^Tabs/).length).toBeGreaterThan(0);
    expect(screen.queryByText('Select')).toBeNull();
  });
});
