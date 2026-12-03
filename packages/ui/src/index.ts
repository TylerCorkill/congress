// @congress/ui: the app's component library. Interactive primitives are built on React
// Aria Components ('use client' files); the presentational ones (Card, Pill, ...) have
// no hooks and work in server components. Design tokens: ./tokens.css
// (@congress/ui/tokens.css). Stories: *.stories.tsx, `npm run storybook`.
import './router';

export type { NavigateOptions } from './router';
export { cx } from './cx';
export { Empty, Spacer, Stack } from './layout';

// interactive (React Aria)
export { Button, LinkButton, ToggleButton, buttonClass } from './Button';
export type { ButtonProps, ButtonVariant, LinkButtonProps, ToggleButtonProps, ToggleButtonVariant } from './Button';
export { SegmentedControl } from './SegmentedControl';
export { Tab, TabList, TabPanel, Tabs } from './Tabs';
export { ComboBox, Select } from './Select';
export type { Option } from './Select';
export { SearchField, TextField } from './TextField';
export { Checkbox, Switch } from './Checkbox';
export { Tooltip } from './Tooltip';
export { Pagination } from './Pagination';
export { Loading, ProgressBar, Spinner } from './ProgressBar';
export { StateTileMap, stepOf } from './StateTileMap';
export type { StateTile } from './StateTileMap';

// presentational
export { Card, cardClass, ErrorBox, Fact, Facts, Notice, Section } from './Card';
export type { NoticeTone } from './Card';
export { Badge, Party, partyOf, Pill, VoteTag } from './Pill';
export type { PartyKey, PillTone, VotePosition } from './Pill';
export { Avatar, initials } from './Avatar';

// charts (HTML, no SVG): presentational
export { DivergingBars } from './DivergingBars';
export type { DivergingRow } from './DivergingBars';
export { ShareBars, sharePct } from './ShareBars';
export type { ShareRow } from './ShareBars';
