'use client';

import type { Key, ReactNode } from 'react';
import {
  Button,
  ComboBox as RACComboBox,
  Input,
  Label,
  ListBox,
  ListBoxItem,
  Popover,
  Select as RACSelect,
  SelectValue,
} from 'react-aria-components';
import { ChevronDown } from './icons';
import type { Option, PickerProps } from './Select.types';
import { cx, fieldBox, fieldBoxFor, fieldLabel, fieldLabelFor, focusRingFor, focusRingInset, inputFocus, listItem, popover } from './styles';

export type { Option, PickerProps };

// React Aria keys can't be '' (it reads as "no key"); '' is a common "All" value in URLs.
const EMPTY = '\u0000';
const enc = (k: string | null | undefined) => (k == null ? null : k === '' ? EMPTY : k);
const dec = (k: Key) => (k === EMPTY ? '' : String(k));

function OptionList<K extends string>({ options, empty }: { options: Option<K>[]; empty?: () => ReactNode }) {
  return (
    <Popover className={popover}>
      <ListBox items={options.map((o) => ({ ...o, id: enc(o.id)! }))} className="outline-hidden" renderEmptyState={empty}>
        {(o) => (
          <ListBoxItem id={o.id} textValue={o.label} data-testid={o.testID} className={listItem}>
            {o.label}
          </ListBoxItem>
        )}
      </ListBox>
    </Popover>
  );
}

// The list's row when nothing typed matches.
const noMatches = () => <div className="flex min-h-11 items-center px-3 py-2 text-body text-muted">No matches</div>;

const disabledKeys = <K extends string>(options: Option<K>[]) => options.filter((o) => o.disabled).map((o) => enc(o.id)!);

// A dropdown of fixed options (Congress, bill type, sort, state). Keyboard: Space, Enter or
// the arrow keys open it, typing jumps to a matching option, Escape closes.
export function Select<K extends string>({ label, options, value, onChange, placeholder, isDisabled, className, tone = 'default', 'aria-label': ariaLabel }: PickerProps<K>) {
  return (
    <RACSelect
      aria-label={ariaLabel}
      value={enc(value)}
      onChange={(k) => k != null && onChange(dec(k) as K)}
      disabledKeys={disabledKeys(options)}
      placeholder={placeholder}
      isDisabled={isDisabled}
      className={cx('flex flex-col gap-2', className)}
    >
      {label && <Label className={fieldLabelFor(tone)}>{label}</Label>}
      <Button className={`${fieldBoxFor(tone)} flex cursor-pointer items-center gap-2 text-left ${focusRingFor(tone)}`}>
        <SelectValue className={cx('flex-1 truncate', tone === 'navy' ? 'data-placeholder:text-on-navy-muted' : 'data-placeholder:text-muted')} />
        <ChevronDown className={tone === 'navy' ? 'text-on-navy-muted' : 'text-muted'} />
      </Button>
      <OptionList options={options} />
    </RACSelect>
  );
}

// A select you can type into to filter a long list (states). Keyboard: type to filter,
// the arrow keys move through matches, Enter picks, Escape restores the selection. The list
// stays open and says "No matches" when nothing does.
export function ComboBox<K extends string>({ label, options, value, onChange, placeholder, isDisabled, className, 'aria-label': ariaLabel }: PickerProps<K>) {
  return (
    <RACComboBox
      aria-label={ariaLabel}
      value={enc(value)}
      onChange={(k) => k != null && onChange(dec(k) as K)}
      disabledKeys={disabledKeys(options)}
      isDisabled={isDisabled}
      menuTrigger="focus"
      allowsEmptyCollection
      className={cx('flex flex-col gap-2', className)}
    >
      {label && <Label className={fieldLabel}>{label}</Label>}
      <div className="relative flex">
        <Input placeholder={placeholder} className={`${fieldBox} ${inputFocus} w-full pr-12`} />
        <Button className={`absolute inset-y-0 right-0 flex w-11 cursor-pointer items-center justify-center border-0 bg-transparent text-muted data-disabled:cursor-default ${focusRingInset}`}>
          <ChevronDown />
        </Button>
      </div>
      <OptionList options={options} empty={noMatches} />
    </RACComboBox>
  );
}
