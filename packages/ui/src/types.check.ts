import type { ComponentProps } from 'react';
import type { Button, LinkButton, ToggleButton } from './Button';
import type { ButtonCommonProps, LinkButtonCommonProps, ToggleButtonCommonProps } from './Button.types';
import type { Checkbox, Switch } from './Checkbox';
import type { CheckboxCommonProps, SwitchCommonProps } from './Checkbox.types';
import type { Tab, TabList, TabPanel, Tabs } from './Tabs';
import type { TabCommonProps, TabListCommonProps, TabPanelCommonProps, TabsCommonProps } from './Tabs.types';
import type { SearchField, TextField } from './TextField';
import type { SearchFieldCommonProps, TextFieldCommonProps } from './TextField.types';
import type { Tooltip } from './Tooltip';
import type { TooltipCommonProps } from './Tooltip.types';

// Compile-time only (nothing imports this file): the web components whose props come from
// React Aria must accept every prop of the shared *.types.ts, so code written against the
// shared props works on both platforms. The native components are typed from the shared
// props directly. A drift fails `npm run typecheck` here.
type Accepts<Props, Common extends Props> = Common;

export type WebAcceptsCommonProps = [
  Accepts<ComponentProps<typeof Button>, ButtonCommonProps>,
  Accepts<ComponentProps<typeof LinkButton>, LinkButtonCommonProps>,
  Accepts<ComponentProps<typeof ToggleButton>, ToggleButtonCommonProps>,
  Accepts<ComponentProps<typeof Tabs>, TabsCommonProps>,
  Accepts<ComponentProps<typeof TabList>, TabListCommonProps>,
  Accepts<ComponentProps<typeof Tab>, TabCommonProps>,
  Accepts<ComponentProps<typeof TabPanel>, TabPanelCommonProps>,
  Accepts<ComponentProps<typeof TextField>, TextFieldCommonProps>,
  Accepts<ComponentProps<typeof SearchField>, SearchFieldCommonProps>,
  Accepts<ComponentProps<typeof Checkbox>, CheckboxCommonProps>,
  Accepts<ComponentProps<typeof Switch>, SwitchCommonProps>,
  Accepts<ComponentProps<typeof Tooltip>, TooltipCommonProps>,
];
