// @congress/ui: the app's component library, one API on two platforms. Each component has
// a web file (X.tsx: React Aria Components for the interactive ones, Tailwind classes) and
// a native one (X.native.tsx: React Native, styled from the tokens), which Metro picks;
// their shared props are in X.types.ts. Interactive web files are 'use client'; the
// presentational ones (Card, Pill, ...) have no hooks and work in server components.
// Design tokens: ./tokens.css (@congress/ui/tokens.css) and the generated native module
// (@congress/ui/tokens). Native-only helpers (theme, Text, Screen): @congress/ui/native.
// Stories: *.stories.tsx, `npm run storybook`.
import './router';

export type { NavigateOptions } from './router';
export { cx } from './cx';
export { Empty, Spacer, Stack } from './layout';
export type { EmptyProps, StackProps } from './layout';

// interactive (React Aria on the web)
export { Button, LinkButton, ToggleButton, buttonClass } from './Button';
export type { ButtonProps, ButtonVariant, LinkButtonProps, ToggleButtonProps, ToggleButtonVariant } from './Button';
export { RadioGroup } from './RadioGroup';
export type { RadioGroupProps } from './RadioGroup';
export { SegmentedControl } from './SegmentedControl';
export type { SegmentedControlProps } from './SegmentedControl';
export { Tab, TabList, TabPanel, Tabs } from './Tabs';
export { ComboBox, Select } from './Select';
export type { Option, PickerProps } from './Select';
export { SearchField, TextField } from './TextField';
export type { SearchFieldProps, TextFieldProps } from './TextField';
export { Checkbox, Switch } from './Checkbox';
export type { CheckboxProps, SwitchProps } from './Checkbox';
export { Tooltip } from './Tooltip';
export { Pagination } from './Pagination';
export type { PaginationProps } from './Pagination';
export { Pager } from './Pager';
export type { PagerProps } from './Pager';
export { Loading, ProgressBar, Spinner } from './ProgressBar';
export type { LoadingProps, ProgressBarProps, SpinnerProps } from './ProgressBar';
export { StateTileMap } from './StateTileMap';
export type { StateTile, StateTileMapProps } from './StateTileMap';
export { StatTiles } from './StatTiles';
export type { StatTile, StatTilesProps } from './StatTiles';
export { MeetingCalendar } from './MeetingCalendar';
export type { MeetingCalendarProps } from './MeetingCalendar';

// presentational
export { Card, cardClass, ErrorBox, Fact, Facts, Notice, Section } from './Card';
export type { CardProps, NoticeProps, NoticeTone, SectionProps } from './Card';
export { Badge, Party, partyOf, Pill, VoteTag } from './Pill';
export type { PartyKey, PillTone, VotePosition } from './Pill';
export { Avatar, initials } from './Avatar';
export type { AvatarProps } from './Avatar';

// record pages: presentational
export { PageTitle } from './PageTitle';
export type { PageTitleProps } from './PageTitle';
export { RecordHero } from './RecordHero';
export type { RecordHeroProps } from './RecordHero';
export { heroTitleSize } from './RecordHero.types';
export { CountList } from './CountList';
export type { Count, CountListProps } from './CountList';
export { DetailLayout, FactList, Frame, RecordSection, shownFacts } from './RecordPage';
export type { DetailLayoutProps, Fact as RecordFact, FactListProps, FrameProps, RecordSectionProps } from './RecordPage';

// record lists (React Aria on the web)
export { RecordList, RecordRow } from './RecordList';
export type { ListRecord, RecordListProps, RecordRowProps, StatusLayout } from './RecordList';

export { VoteList, VoteListRow } from './VoteList';
export type { ListVote, VoteListProps, VoteListRowProps } from './VoteList';

// what happened and how far it got: presentational
export { ActionList } from './ActionList';
export type { ActionListProps, ListAction } from './ActionList';
export { ProgressSteps } from './ProgressSteps';
export type { ProgressStep, ProgressStepsProps } from './ProgressSteps';

// counts as bars
export { BarList } from './BarList';
export type { BarItem, BarListProps } from './BarList';

// loading placeholder rows: presentational
export { LoadingRows } from './LoadingRows';
export type { LoadingRowsProps } from './LoadingRows';

// charts (no SVG): presentational
export { DivergingBars } from './DivergingBars';
export type { DivergingBarsProps, DivergingRow } from './DivergingBars';
export { ShareBars, sharePct } from './ShareBars';
export type { ShareBarsProps, ShareRow } from './ShareBars';
export { PartySplit } from './PartySplit';
export type { PartySplitProps } from './PartySplit';

// roll calls: presentational
export { VoteTotals, voteShares } from './VoteTotals';
export type { VoteTotalsProps } from './VoteTotals';
export { PartyVoteTable } from './PartyVoteTable';
export type { PartyVote, PartyVoteTableProps } from './PartyVoteTable';
