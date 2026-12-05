import { afterEach, describe, expect, jest, test } from '@jest/globals';
import { StyleSheet, Text } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { ErrorBox, ExtLinks, openExternal, photoUrl } from './common';
import { SafeHtml } from './SafeHtml';

afterEach(() => {
  jest.clearAllMocks();
});

describe('common', () => {
  test('ErrorBox shows the error message', async () => {
    await render(<ErrorBox error={new Error('Boom')} />);
    expect(screen.getByText(/Boom/)).toBeTruthy();
  });

  test('photoUrl keys on the Bioguide ID', () => {
    expect(photoUrl('P000197')).toBe('https://unitedstates.github.io/images/congress/225x275/P000197.jpg');
    expect(photoUrl()).toBeUndefined();
  });

  test('openExternal opens safe urls only', () => {
    openExternal('https://example.com/a.pdf');
    expect(WebBrowser.openBrowserAsync).toHaveBeenCalledWith('https://example.com/a.pdf');
    jest.clearAllMocks();
    openExternal('javascript:alert(1)');
    openExternal(undefined);
    expect(WebBrowser.openBrowserAsync).not.toHaveBeenCalled();
  });

  test('ExtLinks lists unique safe links, labelled by label, type, format, name or Link', async () => {
    await render(
      <ExtLinks
        list={[
          { url: 'https://a.test/1', label: 'Label' },
          { url: 'https://a.test/1', label: 'Dupe' },
          { url: 'https://a.test/2', type: 'PDF' },
          { url: 'https://a.test/3', format: 'Text' },
          { url: 'https://a.test/4', name: 'Named' },
          { url: 'https://a.test/5' },
          { url: 'javascript:x' },
          {},
        ]}
      />,
    );
    for (const label of ['Label', 'PDF', 'Text', 'Named', 'Link']) expect(screen.getByText(new RegExp(`^${label} ↗`))).toBeTruthy();
    expect(screen.queryByText(/Dupe/)).toBeNull();
    await fireEvent.press(screen.getByText(/^PDF/));
    expect(WebBrowser.openBrowserAsync).toHaveBeenCalledWith('https://a.test/2');
  });

  test('ExtLinks renders nothing without links, and with no list', async () => {
    const a = await render(<ExtLinks />);
    expect(a.toJSON()).toBeNull();
    const b = await render(<ExtLinks list={[{ url: 'ftp://nope' }]} />);
    expect(b.toJSON()).toBeNull();
  });
});

describe('SafeHtml', () => {
  test('draws paragraphs, headings, emphasis, breaks and lists', async () => {
    await render(
      <SafeHtml html="<h3>Title</h3><p>Plain <b>bold</b> <i>ital</i><br>after</p><ul><li>One</li><li>Two</li></ul><ol><li>First</li></ol>" />,
    );
    expect(screen.getByText('Title')).toBeTruthy();
    expect(screen.getByText('bold')).toBeTruthy();
    expect(screen.getByText('ital').props.style).toBeTruthy();
    expect(screen.getByText('One')).toBeTruthy();
    expect(screen.getByText('Two')).toBeTruthy();
    expect(screen.getByText('First')).toBeTruthy();

    expect(Text).toBeDefined();
  });

  test('a second paragraph inside a list item lines up under the first, with no marker of its own', async () => {
    await render(<SafeHtml html="<ul><li><p>First para</p><p>Continued</p></li></ul>" />);
    const first = screen.getByText('First para');
    const second = screen.getByText('Continued');
    expect(screen.getByText('•', { includeHiddenElements: true })).toBeTruthy();
    // the marker sits at the left edge; the continuation is indented past it (the 21pt marker column plus the list's own 21pt)
    const indent = (el: typeof first) => {
      let node = el.parent;
      while (node && !(node.props.style && 'paddingLeft' in StyleSheet.flatten(node.props.style))) node = node.parent;
      return StyleSheet.flatten(node!.props.style).paddingLeft;
    };
    expect(indent(second)).toBe(42);
    expect(indent(first)).toBe(0);
  });

  test('serif family and empty html', async () => {
    await render(<SafeHtml html="<p>Serif</p>" family="serif" />);
    expect(screen.getByText('Serif')).toBeTruthy();
    const { toJSON } = await render(<SafeHtml html="" />);
    expect(toJSON()).toBeTruthy();
  });
});
