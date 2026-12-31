import { useState } from 'react';
import { Pressable, Text as RNText, TextInput, View, type StyleProp, type TextInputProps, type ViewStyle } from 'react-native';
import { Close } from './icons';
import type { FieldProps, SearchFieldCommonProps, TextFieldCommonProps } from './TextField.types';
import { fieldBox, fieldLabel, fieldPlaceholder, fieldText, focusedField } from './native/field';
import { textOf } from './native/label';
import { maxScale, MIN_TOUCH, useTheme } from './native/theme';

// Native TextField and SearchField: a TextInput in the design system's field box, with
// the caps label and the description; the input shows the accent ring while focused.
// SearchField adds a clear button and the keyboard's search key (onSubmit).
export type { FieldProps };
type NativeExtras = {
  style?: StyleProp<ViewStyle>;
  /** Native keyboard options passed to the TextInput. */
  keyboardType?: TextInputProps['keyboardType'];
  autoCapitalize?: TextInputProps['autoCapitalize'];
  returnKeyType?: TextInputProps['returnKeyType'];
  testID?: string;
};
export type TextFieldProps = TextFieldCommonProps & NativeExtras;
export type SearchFieldProps = SearchFieldCommonProps & NativeExtras;

// React Native's autoComplete takes a fixed set of hints; the web's free string maps
// onto it where it names one, else off.
const AUTOCOMPLETE = new Set(['off', 'email', 'name', 'username', 'password', 'postal-code', 'tel', 'street-address', 'country', 'one-time-code']);
const autoCompleteOf = (v?: string) => (v && AUTOCOMPLETE.has(v) ? (v as TextInputProps['autoComplete']) : v ? 'off' : undefined);

function Field({ search, ...props }: SearchFieldProps & { search?: boolean }) {
  const t = useTheme();
  const {
    label,
    description,
    placeholder,
    value,
    defaultValue,
    onChange,
    onSubmit,
    onClear,
    isDisabled,
    isReadOnly,
    autoFocus,
    autoComplete,
    'aria-label': ariaLabel,
    tone = 'default',
    style,
    keyboardType,
    autoCapitalize,
    returnKeyType,
    testID,
  } = props;
  const [own, setOwn] = useState(defaultValue ?? '');
  const [focused, setFocused] = useState(false);
  const text = value ?? own;
  const set = (v: string) => {
    setOwn(v);
    onChange?.(v);
  };
  return (
    <View style={[{ gap: 4 }, style]}>
      {label != null && (
        <RNText style={fieldLabel(t, tone)} maxFontSizeMultiplier={maxScale.control} importantForAccessibility="no" accessibilityElementsHidden>
          {label}
        </RNText>
      )}
      <View style={[fieldBox(t, tone), { paddingHorizontal: 0 }, focused && focusedField(t, tone), isDisabled && { opacity: 0.5 }]}>
        <TextInput
          value={text}
          onChangeText={set}
          onSubmitEditing={() => onSubmit?.(text)}
          placeholder={placeholder}
          placeholderTextColor={fieldPlaceholder(t, tone)}
          editable={!isDisabled && !isReadOnly}
          autoFocus={autoFocus}
          autoComplete={autoCompleteOf(autoComplete)}
          autoCorrect={search ? false : undefined}
          autoCapitalize={autoCapitalize ?? (search ? 'none' : undefined)}
          keyboardType={keyboardType}
          returnKeyType={returnKeyType ?? (search ? 'search' : undefined)}
          accessibilityLabel={ariaLabel ?? (textOf(label) || undefined)}
          accessibilityHint={description ? textOf(description) : undefined}
          accessibilityState={{ disabled: !!isDisabled }}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          maxFontSizeMultiplier={maxScale.control}
          selectionColor={t.colors.accent}
          testID={testID}
          style={[fieldText(t, tone), { flex: 1, minHeight: MIN_TOUCH - 2, paddingHorizontal: 10, paddingVertical: 8 }]}
        />
        {search && text !== '' && !isDisabled && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Clear"
            onPress={() => {
              set('');
              onClear?.();
            }}
            hitSlop={4}
            style={{ width: 36, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center' }}
          >
            <Close color={tone === 'navy' ? t.colors.onNavyMuted : t.colors.muted} />
          </Pressable>
        )}
      </View>
      {description != null && (
        <RNText style={[t.text('small'), { color: t.colors.muted }]} importantForAccessibility="no" accessibilityElementsHidden>
          {description}
        </RNText>
      )}
    </View>
  );
}

/** A labelled text input (filters, "Go to bill"). */
export function TextField(props: TextFieldProps) {
  return <Field {...props} />;
}

/** A search input with a clear button; the keyboard's search key submits. */
export function SearchField(props: SearchFieldProps) {
  return <Field {...props} search />;
}
