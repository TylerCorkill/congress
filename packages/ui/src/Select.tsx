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
import { Check, ChevronDown } from './icons';
import { cx, fieldBox, fieldBoxFor, fieldLabel, fieldLabelFor, focusRing, inputFocus, listItem, popover, type FieldTone } from './styles';

export type Option<K extends string> = { id: K; label: string; disabled?: boolean };

// React Aria keys can't be '' (it reads as "no key"); '' is a common "All" value in URLs.
const EMPTY = '\u0000';
const enc = (k: string | null | undefined) => (k == null ? null : k === '' ? EMPTY : k);
const dec = (k: Key) => (k === EMPTY ? '' : String(k));

type PickerProps<K extends string> = {
  /** Visible caps label; give aria-label instead when there is none. */
  label?: ReactNode;
  'aria-label'?: string;
  options: Option<K>[];
  /** The selected id; null shows the placeholder. */
  value: K | null;
  onChange: (k: K) => void;
  placeholder?: string;
  isDisabled?: boolean;
  className?: string;
  /** "navy": for the masthead (dark field on the navy bar). */
  tone?: FieldTone;
};

function OptionList<K extends string>({ options }: { options: Option<K>[] }) {
  return (
    <Popover className={popover}>
      <ListBox items={options.map((o) => ({ ...o, id: enc(o.id)! }))} className="outline-hidden">
        {(o) => (
          <ListBoxItem id={o.id} textValue={o.label} className={listItem}>
            {({ isSelected }) => (
              <>
                <span className="flex-1">{o.label}</span>
                {isSelected && <Check />}
              </>
            )}
          </ListBoxItem>
        )}
      </ListBox>
    </Popover>
  );
}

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
      className={cx('flex flex-col gap-1', className)}
    >
      {label && <Label className={fieldLabelFor(tone)}>{label}</Label>}
      <Button className={`${fieldBoxFor(tone)} flex cursor-pointer items-center gap-2 text-left ${focusRing}`}>
        <SelectValue className={cx('flex-1 truncate', tone === 'navy' ? 'data-placeholder:text-on-navy-muted' : 'data-placeholder:text-muted')} />
        <ChevronDown className={tone === 'navy' ? 'text-on-navy-muted' : 'text-muted'} />
      </Button>
      <OptionList options={options} />
    </RACSelect>
  );
}

// A select you can type into to filter a long list (states). Keyboard: type to filter,
// the arrow keys move through matches, Enter picks, Escape restores the selection.
export function ComboBox<K extends string>({ label, options, value, onChange, placeholder, isDisabled, className, 'aria-label': ariaLabel }: PickerProps<K>) {
  return (
    <RACComboBox
      aria-label={ariaLabel}
      value={enc(value)}
      onChange={(k) => k != null && onChange(dec(k) as K)}
      disabledKeys={disabledKeys(options)}
      isDisabled={isDisabled}
      menuTrigger="focus"
      className={cx('flex flex-col gap-1', className)}
    >
      {label && <Label className={fieldLabel}>{label}</Label>}
      <div className="relative flex">
        <Input placeholder={placeholder} className={`${fieldBox} ${inputFocus} w-full pr-9`} />
        <Button className={`absolute inset-y-0 right-0 flex w-9 cursor-pointer items-center justify-center rounded-r-control border-0 bg-transparent text-muted ${focusRing}`}>
          <ChevronDown />
        </Button>
      </div>
      <OptionList options={options} />
    </RACComboBox>
  );
}
