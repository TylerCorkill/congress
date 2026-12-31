import { useContext, useState } from 'react';
import { Pressable, Text as RNText, TextInput, View, type StyleProp, type TextInputProps, type ViewStyle } from 'react-native';
import type { FieldProps, SearchFieldCommonProps, TextFieldCommonProps } from './TextField.types';
import { FIELD_HEIGHT, fieldBox, fieldLabel, fieldPlaceholder, fieldText, focusedField } from './native/field';
import { textOf } from './native/label';
import { FocusRingColor } from './native/ringColor';
import { maxScale, MIN_TOUCH, useTheme } from './native/theme';

// Native TextField and SearchField: a TextInput in the design system's field box, with
// the label and the description; the input shows the accent ring while focused.
// SearchField adds a "Clear" button and the keyboard's search key (onSubmit).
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
  const ringColor = useContext(FocusRingColor);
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
    <View style={[{ gap: 8 }, style]}>
      {label != null && (
        <RNText style={fieldLabel(t, tone)} maxFontSizeMultiplier={maxScale.control} importantForAccessibility="no" accessibilityElementsHidden>
          {label}
        </RNText>
      )}
      <View style={[fieldBox(t, tone, isDisabled), { paddingHorizontal: 0, gap: 0 }, focused && focusedField(t, tone, ringColor)]}>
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
          style={[fieldText(t, tone, isDisabled), { flex: 1, minHeight: FIELD_HEIGHT - 2, paddingHorizontal: 12, paddingVertical: 8 }]}
        />
        {search && text !== '' && !isDisabled && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Clear"
            onPress={() => {
              set('');
              onClear?.();
            }}
            style={{ minWidth: MIN_TOUCH, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 }}
          >
            <RNText
              maxFontSizeMultiplier={maxScale.control}
              style={[t.text('small'), { color: tone === 'navy' ? t.colors.onNavyMuted : t.colors.accent, textDecorationLine: 'underline' }]}
            >
              Clear
            </RNText>
          </Pressable>
        )}
      </View>
      {description != null && (
        <RNText style={[t.text('caption'), { color: t.colors.muted }]} importantForAccessibility="no" accessibilityElementsHidden>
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
