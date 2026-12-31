import { useState, type ReactNode } from 'react';
import { FlatList, KeyboardAvoidingView, Modal, Platform, Pressable, Text as RNText, TextInput, View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Check, ChevronDown, Close } from './icons';
import type { Option, PickerProps } from './Select.types';
import { fieldBox, fieldLabel, fieldPlaceholder, fieldRing, fieldText, focusedField } from './native/field';
import { textOf } from './native/label';
import { Text, useFocusRing } from './native/Text';
import { maxScale, MIN_TOUCH, useTheme } from './native/theme';

// Native Select and ComboBox: a field-shaped trigger that opens the options in a bottom
// sheet (a modal; Android's Back and a tap outside close it). ComboBox adds a filter box
// at the top of the sheet. Same props as the web (Select.tsx); '' is a valid id.
export type { Option, PickerProps };

type NativePickerProps<K extends string> = PickerProps<K> & { style?: StyleProp<ViewStyle>; triggerStyle?: StyleProp<ViewStyle> };

function Trigger<K extends string>({
  props,
  onOpen,
  open,
}: {
  props: NativePickerProps<K>;
  onOpen: () => void;
  open: boolean;
}) {
  const t = useTheme();
  const focus = useFocusRing();
  const { label, options, value, placeholder, isDisabled, tone = 'default', 'aria-label': ariaLabel, style, triggerStyle } = props;
  const selected = options.find((o) => o.id === value);
  const name = ariaLabel ?? (textOf(label) || undefined);
  return (
    <View style={[{ gap: 4 }, style]}>
      {label != null && (
        <RNText style={fieldLabel(t, tone)} maxFontSizeMultiplier={maxScale.control} importantForAccessibility="no" accessibilityElementsHidden>
          {label}
        </RNText>
      )}
      <Pressable
        accessibilityRole="combobox"
        accessibilityLabel={name}
        accessibilityValue={{ text: selected?.label ?? placeholder ?? '' }}
        accessibilityHint="Opens the list of options"
        accessibilityState={{ disabled: !!isDisabled, expanded: open }}
        disabled={isDisabled}
        onPress={onOpen}
        {...focus.handlers}
        style={({ pressed }) => [fieldBox(t, tone), pressed && { opacity: 0.75 }, isDisabled && { opacity: 0.5 }, focus.focused && fieldRing(t, tone), triggerStyle]}
      >
        <RNText numberOfLines={1} maxFontSizeMultiplier={maxScale.control} style={[fieldText(t, tone), { flex: 1 }, !selected && { color: fieldPlaceholder(t, tone) }]}>
          {selected?.label ?? placeholder ?? ''}
        </RNText>
        <ChevronDown color={tone === 'navy' ? t.colors.onNavyMuted : t.colors.muted} />
      </Pressable>
    </View>
  );
}

function OptionRow<K extends string>({ option, selected, onPick }: { option: Option<K>; selected: boolean; onPick: () => void }) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={option.label}
      accessibilityState={{ selected, disabled: !!option.disabled }}
      disabled={option.disabled}
      onPress={onPick}
      style={({ pressed }) => ({
        minHeight: 48,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        paddingHorizontal: 12,
        borderRadius: t.radii.control,
        backgroundColor: pressed ? t.colors.surface2 : 'transparent',
      })}
    >
      <RNText
        maxFontSizeMultiplier={maxScale.control}
        style={[t.text('control', { weight: selected ? 600 : 400 }), { flex: 1, color: option.disabled ? t.colors.muted : selected ? t.colors.accent : t.colors.text }]}
      >
        {option.label}
      </RNText>
      {selected && <Check color={t.colors.accent} />}
    </Pressable>
  );
}

function Sheet<K extends string>({
  title,
  options,
  value,
  open,
  onClose,
  onPick,
  filter,
}: {
  title: ReactNode;
  options: Option<K>[];
  value: K | null;
  open: boolean;
  onClose: () => void;
  onPick: (k: K) => void;
  filter?: { query: string; setQuery: (q: string) => void; placeholder?: string };
}) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const [inputFocused, setInputFocused] = useState(false);
  const q = filter?.query.trim().toLowerCase() ?? '';
  const shown = q ? options.filter((o) => o.label.toLowerCase().includes(q)) : options;
  return (
    <Modal visible={open} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Pressable accessibilityLabel="Close" accessibilityRole="button" onPress={onClose} style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: 'rgba(11, 17, 28, 0.45)' }} />
        <View
          accessibilityViewIsModal
          style={[
            {
              alignSelf: 'center',
              width: '100%',
              maxWidth: 560,
              maxHeight: '80%',
              backgroundColor: t.colors.surface,
              borderTopLeftRadius: 12,
              borderTopRightRadius: 12,
              borderWidth: t.scheme === 'dark' ? 1 : 0,
              borderColor: t.colors.border,
              paddingBottom: Math.max(insets.bottom, 12),
            },
            t.shadow.pop,
          ]}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', paddingLeft: 16, paddingRight: 4, paddingTop: 8, minHeight: 52 }}>
            <Text token="heading" accessibilityRole="header" style={{ flex: 1 }} numberOfLines={1}>
              {title}
            </Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} style={{ width: MIN_TOUCH, height: MIN_TOUCH, alignItems: 'center', justifyContent: 'center' }}>
              <Close color={t.colors.muted} size={18} />
            </Pressable>
          </View>
          {filter && (
            <View style={{ paddingHorizontal: 12, paddingBottom: 8 }}>
              <TextInput
                autoFocus
                value={filter.query}
                onChangeText={filter.setQuery}
                placeholder={filter.placeholder ?? 'Filter'}
                placeholderTextColor={fieldPlaceholder(t)}
                accessibilityLabel={`Filter ${textOf(title)}`}
                autoCorrect={false}
                autoCapitalize="none"
                returnKeyType="done"
                clearButtonMode="while-editing"
                onFocus={() => setInputFocused(true)}
                onBlur={() => setInputFocused(false)}
                onSubmitEditing={() => {
                  const first = shown.find((o) => !o.disabled);
                  if (first) onPick(first.id);
                }}
                maxFontSizeMultiplier={maxScale.control}
                style={[fieldBox(t), fieldText(t), inputFocused && focusedField(t)]}
              />
            </View>
          )}
          <FlatList
            data={shown}
            keyExtractor={(o) => `k${o.id}`}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ paddingHorizontal: 4 }}
            initialScrollIndex={filter ? undefined : Math.max(0, shown.findIndex((o) => o.id === value))}
            getItemLayout={(_, i) => ({ length: 48, offset: 48 * i, index: i })}
            renderItem={({ item }) => <OptionRow option={item} selected={item.id === value} onPick={() => onPick(item.id)} />}
            ListEmptyComponent={
              <Text tone="muted" style={{ padding: 16, textAlign: 'center' }}>
                No matches
              </Text>
            }
          />
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

/** A dropdown of fixed options (Congress, bill type, sort, state) in a bottom sheet. */
export function Select<K extends string>(props: NativePickerProps<K>) {
  const [open, setOpen] = useState(false);
  const { label, options, value, onChange, 'aria-label': ariaLabel } = props;
  return (
    <>
      <Trigger props={props} open={open} onOpen={() => setOpen(true)} />
      <Sheet
        title={label ?? ariaLabel ?? ''}
        options={options}
        value={value}
        open={open}
        onClose={() => setOpen(false)}
        onPick={(k) => {
          setOpen(false);
          if (k !== value) onChange(k);
        }}
      />
    </>
  );
}

/** A select with a filter box, for long lists (states). */
export function ComboBox<K extends string>(props: NativePickerProps<K>) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const { label, options, value, onChange, placeholder, 'aria-label': ariaLabel } = props;
  const close = () => {
    setOpen(false);
    setQuery('');
  };
  return (
    <>
      <Trigger props={props} open={open} onOpen={() => setOpen(true)} />
      <Sheet
        title={label ?? ariaLabel ?? ''}
        options={options}
        value={value}
        open={open}
        onClose={close}
        filter={{ query, setQuery, placeholder }}
        onPick={(k) => {
          close();
          if (k !== value) onChange(k);
        }}
      />
    </>
  );
}
