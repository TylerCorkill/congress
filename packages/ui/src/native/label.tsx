import { Children, isValidElement, type ReactNode } from 'react';
import { Text as RNText, type StyleProp, type TextStyle } from 'react-native';

// React Native has no inherited text colour: a control's label text has to be in a Text
// with the control's style. Strings and numbers become one Text; elements (icons, a
// <Text> of the caller's) stay as they are.
export function label(children: ReactNode, style: StyleProp<TextStyle>, maxFontSizeMultiplier?: number): ReactNode {
  const parts = Children.toArray(children);
  if (parts.every((c) => typeof c === 'string' || typeof c === 'number'))
    return parts.length ? (
      <RNText style={style} maxFontSizeMultiplier={maxFontSizeMultiplier} numberOfLines={1}>
        {parts.join('')}
      </RNText>
    ) : null;
  return parts.map((c, i) =>
    isValidElement(c) ? (
      c
    ) : (
      <RNText key={`t${i}`} style={style} maxFontSizeMultiplier={maxFontSizeMultiplier}>
        {String(c)}
      </RNText>
    ),
  );
}

/** The text of a node, for an accessibility label ('' when it holds elements only). */
export function textOf(node: ReactNode): string {
  return Children.toArray(node)
    /* v8 ignore next -- Children.toArray leaves only strings, numbers and elements */
    .map((c) => (typeof c === 'string' || typeof c === 'number' ? String(c) : isValidElement<{ children?: ReactNode }>(c) ? textOf(c.props.children) : ''))
    .join('');
}
