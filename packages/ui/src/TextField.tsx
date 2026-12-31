'use client';

import {
  Button,
  Input,
  Label,
  SearchField as RACSearchField,
  Text,
  TextField as RACTextField,
  type SearchFieldProps as RACSearchFieldProps,
  type TextFieldProps as RACTextFieldProps,
} from 'react-aria-components';
import { Close } from './icons';
import { cx, fieldBox, fieldBoxFor, fieldLabel, fieldLabelFor, focusRingFor, inputFocus, inputFocusFor, type FieldTone } from './styles';
import type { FieldProps } from './TextField.types';

export type TextFieldProps = Omit<RACTextFieldProps, 'className' | 'children'> & FieldProps;
export type SearchFieldProps = Omit<RACSearchFieldProps, 'className' | 'children'> & FieldProps & { tone?: FieldTone };

// A labelled text input (filters, "Go to bill").
export function TextField({ label, description, placeholder, size, className, inputClassName, ...props }: TextFieldProps) {
  return (
    <RACTextField {...props} className={cx('flex flex-col gap-1', className)}>
      {label && <Label className={fieldLabel}>{label}</Label>}
      <Input placeholder={placeholder} size={size} className={cx(fieldBox, inputFocus, inputClassName)} />
      {description && (
        <Text slot="description" className="text-small text-muted">
          {description}
        </Text>
      )}
    </RACTextField>
  );
}

// A search input with a clear button. Escape clears it. tone="navy" for the masthead.
export function SearchField({
  label,
  description,
  placeholder,
  size,
  className,
  inputClassName,
  tone = 'default',
  ...props
}: SearchFieldProps) {
  return (
    <RACSearchField {...props} className={cx('group flex flex-col gap-1', className)}>
      {label && <Label className={fieldLabelFor(tone)}>{label}</Label>}
      <div className="relative flex">
        <Input
          placeholder={placeholder}
          size={size}
          className={cx(fieldBoxFor(tone), inputFocusFor(tone), 'w-full pr-9 [&::-webkit-search-cancel-button]:hidden', inputClassName)}
        />
        <Button
          aria-label="Clear"
          className={cx(
            'absolute inset-y-0 right-0 flex w-9 cursor-pointer items-center justify-center border-0 bg-transparent group-data-empty:hidden',
            tone === 'navy' ? 'text-on-navy-muted data-hovered:text-on-navy' : 'text-muted data-hovered:text-ink',
            focusRingFor(tone),
          )}
        >
          <Close />
        </Button>
      </div>
      {description && (
        <Text slot="description" className="text-small text-muted">
          {description}
        </Text>
      )}
    </RACSearchField>
  );
}
