import { createContext, isValidElement, use, useState, type ComponentType, type ReactNode } from 'react';
import { ScrollView, View } from 'react-native';
import {
  Avatar,
  Badge,
  Button,
  Card,
  Checkbox,
  ComboBox,
  DivergingBars,
  Empty,
  ErrorBox,
  Fact,
  Facts,
  LinkButton,
  Loading,
  LoadingRows,
  Notice,
  Pager,
  Party,
  PartyVoteTable,
  Pill,
  ProgressBar,
  ProgressSteps,
  RadioGroup,
  RecordList,
  RecordRow,
  SearchField,
  Section,
  SegmentedControl,
  Select,
  ShareBars,
  Spinner,
  Stack,
  Switch,
  Tab,
  TabList,
  TabPanel,
  Tabs,
  TextField,
  ToggleButton,
  Tooltip,
  VoteTag,
  VoteList,
  type Option,
} from '@congress/ui';
import { Screen, Text, useTheme } from '@congress/ui/native';
import * as CountListStories from '@congress/ui/stories/CountList';
import * as ActionListStories from '@congress/ui/stories/ActionList';
import * as ProgressStepsStories from '@congress/ui/stories/ProgressSteps';
import * as BarListStories from '@congress/ui/stories/BarList';
import * as RecordHeroStories from '@congress/ui/stories/RecordHero';
import * as AvatarStories from '@congress/ui/stories/Avatar';
import * as ButtonStories from '@congress/ui/stories/Button';
import * as CardStories from '@congress/ui/stories/Card';
import * as CheckboxStories from '@congress/ui/stories/Checkbox';
import * as DivergingBarsStories from '@congress/ui/stories/DivergingBars';
import * as LoadingRowsStories from '@congress/ui/stories/LoadingRows';
import * as MeetingCalendarStories from '@congress/ui/stories/MeetingCalendar';
import * as PagerStories from '@congress/ui/stories/Pager';
import * as PaginationStories from '@congress/ui/stories/Pagination';
import * as PartySplitStories from '@congress/ui/stories/PartySplit';
import * as PartyVoteTableStories from '@congress/ui/stories/PartyVoteTable';
import * as PillStories from '@congress/ui/stories/Pill';
import * as RecordListStories from '@congress/ui/stories/RecordList';
import * as ShareBarsStories from '@congress/ui/stories/ShareBars';
import * as StateTileMapStories from '@congress/ui/stories/StateTileMap';
import * as StatTilesStories from '@congress/ui/stories/StatTiles';
import * as PageTitleStories from '@congress/ui/stories/PageTitle';
import * as TextFieldStories from '@congress/ui/stories/TextField';
import * as TooltipStories from '@congress/ui/stories/Tooltip';
import * as VoteTotalsStories from '@congress/ui/stories/VoteTotals';
import * as VoteListStories from '@congress/ui/stories/VoteList';

// The component gallery (development builds only: /dev/components, e.g.
// `xcrun simctl openurl booted congress://dev/components`): every @congress/ui component's
// variants and states on this device, in the system scheme. Two parts per component:
//
// - "Stories": the web's CSF stories (packages/ui/src/*.stories.tsx) whose story is just
//   args (no render function), drawn with the native component and meta.args + story.args.
//   Stories with a render function draw DOM elements, so they're skipped, as are web-only
//   decorators.
// - "Native": hand-written equivalents of those render stories (all variants side by side,
//   controlled demos).
//
// Storybook for React Native would load the same CSF files, but most of ours render DOM
// (<div className>) and it needs extra native modules; see "Component library" in CLAUDE.md.

type StoryModule = Record<string, unknown> & { default: { title?: string; component?: unknown; args?: object } };

// Whether args hold DOM elements (<b>, <div>: an element whose type is a tag name), which
// React Native can't draw: such a story is web-only, like one with a render function.
function hasDom(v: unknown, depth = 0): boolean {
  if (depth > 6 || v == null || typeof v !== 'object') return false;
  if (isValidElement<{ children?: unknown }>(v)) return typeof v.type === 'string' || hasDom(v.props.children, depth + 1);
  return Object.values(v).some((x) => hasDom(x, depth + 1));
}

function argStories(mod: StoryModule): [name: string, args: object][] {
  return Object.entries(mod)
    .filter(([k, v]) => k !== 'default' && v != null && typeof v === 'object' && !('render' in v))
    .map(([k, v]): [string, object] => [k, { ...mod.default.args, ...(v as { args?: object }).args }])
    .filter(([, args]) => !hasDom(args));
}

function Stories({ mod, fill }: { mod: StoryModule; fill?: boolean }) {
  const t = useTheme();
  const Component = mod.default.component as ComponentType<object>;
  const stories = argStories(mod);
  if (!stories.length) return null;
  return (
    <View style={{ gap: 12 }}>
      {stories.map(([name, args]) => (
        <View key={name} style={{ gap: 6 }}>
          <Text token="chart" tone="muted">
            {name}
          </Text>
          <View style={{ alignItems: fill ? 'stretch' : 'flex-start', borderLeftWidth: 2, borderLeftColor: t.colors.border, paddingLeft: 10 }}>
            <Component {...args} />
          </View>
        </View>
      ))}
    </View>
  );
}

// ?only=Tabs,Select: just the groups whose title starts with one of these (screenshots).
const OnlyContext = createContext<string[] | null>(null);

function Group({ title, stories, fill, children }: { title: string; stories?: StoryModule; fill?: boolean; children?: ReactNode }) {
  const t = useTheme();
  const only = use(OnlyContext);
  if (only && !only.some((o) => title.toLowerCase().startsWith(o.toLowerCase()))) return null;
  return (
    <View style={{ gap: 12, paddingVertical: 16, borderTopWidth: 1, borderTopColor: t.colors.border }}>
      <Text token="title" family="serif" accessibilityRole="header">
        {title}
      </Text>
      {stories && (
        <>
          <Text token="label" tone="muted" caps>
            Stories
          </Text>
          <Stories mod={stories} fill={fill} />
        </>
      )}
      {children && (
        <>
          <Text token="label" tone="muted" caps>
            Native
          </Text>
          {children}
        </>
      )}
    </View>
  );
}

const Row = ({ children }: { children: ReactNode }) => <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>{children}</View>;

const CONGRESSES: Option<string>[] = [
  { id: '119', label: '119th (2025–2026)' },
  { id: '118', label: '118th (2023–2024)' },
  { id: '117', label: '117th (2021–2022)' },
  { id: '116', label: '116th (2019–2020)', disabled: true },
];
const STATES: Option<string>[] = [
  { id: '', label: 'All states' },
  ...['Alabama', 'Alaska', 'Arizona', 'Arkansas', 'California', 'Colorado', 'Connecticut', 'Delaware', 'Florida', 'Georgia', 'Hawaii', 'Idaho', 'Oregon', 'Washington'].map((s) => ({
    id: s.slice(0, 2).toUpperCase(),
    label: s,
  })),
];

function Interactive() {
  const t = useTheme();
  const [toggle, setToggle] = useState(false);
  const [star, setStar] = useState(true);
  const [seg, setSeg] = useState<'all' | 'yes' | 'no'>('all');
  const [party, setParty] = useState<'' | 'D'>('');
  const [tab, setTab] = useState<string | number>('actions');
  const [congress, setCongress] = useState<string | null>('119');
  const [state, setState] = useState<string | null>('');
  const [empty, setEmpty] = useState<string | null>(null);
  const [q, setQ] = useState('defense');
  const [checked, setChecked] = useState(true);
  const [sw, setSw] = useState(false);
  return (
    <>
      <Group title="Button" stories={ButtonStories as StoryModule}>
        <Row>
          <Button variant="primary">Open on congress.gov</Button>
          <Button>Copy link</Button>
          <Button variant="quiet">Hide chart</Button>
          <Button variant="primary" isDisabled>
            Disabled
          </Button>
        </Row>
        <Row>
          <LinkButton href="/members">← Members</LinkButton>
          <LinkButton isDisabled>Next →</LinkButton>
          <LinkButton href="https://www.congress.gov" variant="quiet">
            {'congress.gov ↗\uFE0E'}
          </LinkButton>
        </Row>
        <Row>
          <ToggleButton isSelected={toggle} onChange={setToggle}>
            Crossed party
          </ToggleButton>
          <ToggleButton variant="icon" aria-label="Track this bill" isSelected={star} onChange={setStar}>
            ★
          </ToggleButton>
          <ToggleButton isDisabled>Disabled</ToggleButton>
        </Row>
      </Group>
      <Group title="RadioGroup">
        <RadioGroup
          label="Show votes"
          options={[
            ['all', 'All 431'],
            ['yes', 'Yes 376'],
            ['no', 'No 43'],
          ]}
          value={seg}
          onChange={setSeg}
        />
        <RadioGroup
          label="Party"
          options={[
            ['', 'Any party'],
            ['D', 'Democratic members only, with a label that wraps'],
          ]}
          value={party}
          onChange={setParty}
        />
      </Group>
      <Group title="SegmentedControl">
        <SegmentedControl
          aria-label="Votes"
          options={[
            ['all', 'All'],
            ['yes', 'Yes'],
            ['no', 'No'],
          ]}
          value={seg}
          onChange={setSeg}
        />
      </Group>
      <Group title="Tabs">
        <Card>
          <Tabs selectedKey={tab} onSelectionChange={setTab} disabledKeys={['text']}>
            <TabList aria-label="Bill">
              <Tab id="actions" count={82}>
                Actions
              </Tab>
              <Tab id="cosponsors" count={4}>
                Cosponsors
              </Tab>
              <Tab id="votes">Votes</Tab>
              <Tab id="summary">Summary</Tab>
              <Tab id="related" count={12}>
                Related bills
              </Tab>
              <Tab id="text">Text</Tab>
            </TabList>
            {['actions', 'cosponsors', 'votes', 'summary', 'related'].map((k) => (
              <TabPanel key={k} id={k} style={{ paddingHorizontal: 18, paddingVertical: 16 }}>
                <Text>The {k} panel.</Text>
              </TabPanel>
            ))}
          </Tabs>
        </Card>
      </Group>
      <Group title="Select / ComboBox">
        <Select label="Congress" options={CONGRESSES} value={congress} onChange={setCongress} />
        <Select aria-label="Sort" placeholder="Sort by…" options={CONGRESSES} value={empty} onChange={setEmpty} />
        <ComboBox label="State" options={STATES} value={state} onChange={setState} placeholder="Filter states" />
        {/* v8 ignore next -- a disabled Select never calls onChange; the handler is required by the props */}
        <Select label="Disabled" options={CONGRESSES} value="119" onChange={() => {}} isDisabled />
        <View style={{ backgroundColor: t.colors.navy, padding: 12, borderRadius: 6 }}>
          <Select tone="navy" label="Congress" options={CONGRESSES} value={congress} onChange={setCongress} />
        </View>
      </Group>
      <Group fill title="TextField / SearchField" stories={TextFieldStories as StoryModule}>
        <TextField label="Go to bill" placeholder="e.g. HR 1, S. 5" description="A bill number in any form." />
        <SearchField label="Search" placeholder="Bills, members, votes" value={q} onChange={setQ} />
        <View style={{ backgroundColor: t.colors.navy, padding: 12, borderRadius: 6 }}>
          <SearchField tone="navy" aria-label="Search" placeholder="Search congress.gov" />
        </View>
      </Group>
      <Group title="Checkbox / Switch" stories={CheckboxStories as StoryModule}>
        <Checkbox isSelected={checked} onChange={setChecked}>
          Only bills with votes
        </Checkbox>
        <Switch isSelected={sw} onChange={setSw}>
          Show supporter counts
        </Switch>
        <Switch defaultSelected isDisabled>
          Disabled, on
        </Switch>
      </Group>
      <Group title="Tooltip" stories={TooltipStories as StoryModule}>
        <Text tone="muted" token="small">
          Long-press a control to see its hint.
        </Text>
        <Row>
          <Tooltip content="Copies this page’s link">
            <Button>Copy link</Button>
          </Tooltip>
          <Tooltip content="Below, when there’s room" placement="bottom">
            <Button variant="quiet">Bottom</Button>
          </Tooltip>
        </Row>
      </Group>
      <Group fill title="Pager" stories={PagerStories as StoryModule} />
      <Group fill title="Pagination" stories={PaginationStories as StoryModule} />
      <Group title="Loading / Spinner / ProgressBar">
        <Row>
          <Spinner />
          <Spinner label="Loading votes" />
        </Row>
        <Loading msg="Loading bills…" />
        <ProgressBar label="Counting supporters…" value={12} max={50} valueLabel="12 of 50" />
        <ProgressBar label="Done" value={100} />
      </Group>
    </>
  );
}

const DIVERGING = [
  { key: 'h', label: 'Health', left: 412, right: 268 },
  { key: 'a', label: 'Armed Forces', left: 190, right: 305 },
  { key: 't', label: 'Taxation', left: 220, right: 240 },
  { key: 'z', label: 'Zeros', left: 0, right: 3 },
];

function Presentational() {
  return (
    <>
      <Group fill title="Card / Section / Facts / Notice / ErrorBox" stories={CardStories as StoryModule}>
        <Section title="Sponsor" aside={<Button variant="quiet">Hide</Button>}>
          <Text>Rep. DeFazio, Peter A. [D-OR-4]</Text>
          <Facts>
            <Fact name="Introduced">Jan 3, 2025</Fact>
            <Fact name="Cosponsors">0</Fact>
            <Fact name="Committees">2</Fact>
            <Fact name="Hidden" />
          </Facts>
        </Section>
        <Notice>Tip: tap a bar to see its numbers.</Notice>
        <Notice tone="warning">The server is on the shared DEMO_KEY: supporter counts are skipped.</Notice>
        <Notice tone="danger">Couldn’t load cosponsors (429).</Notice>
        <Notice tone="success">Saved.</Notice>
        <Card>
          <ErrorBox>Couldn’t load the bill.</ErrorBox>
        </Card>
        <Card>
          <Empty>No bills match.</Empty>
        </Card>
        <Stack>
          <Card padded>
            <Text>Stack item 1</Text>
          </Card>
          <Card padded>
            <Text>Stack item 2</Text>
          </Card>
        </Stack>
      </Group>
      <Group title="Pill / Party / VoteTag / Badge" stories={PillStories as StoryModule}>
        <Row>
          <Pill>Introduced</Pill>
          <Pill tone="passed">Passed House</Pill>
          <Pill tone="president">To President</Pill>
          <Pill tone="law">Became law</Pill>
          <Pill tone="bad">Vetoed</Pill>
        </Row>
        <Row>
          <Party party="D">D-OR</Party>
          <Party party="Republican">R-TX</Party>
          <Party party="I" />
          <VoteTag vote="Yes" />
          <VoteTag vote="No" />
          <VoteTag vote="Present" />
          <VoteTag vote="Not Voting" />
          <Badge>3</Badge>
          <Badge>12</Badge>
        </Row>
      </Group>
      <Group title="Avatar" stories={AvatarStories as StoryModule}>
        <Row>
          <Avatar name="Sen. Merkley, Jeff" />
          <Avatar name="Rep. DeFazio, Peter A." size="lg" />
          <Avatar url="https://unitedstates.github.io/images/congress/225x275/M001176.jpg" size="lg" />
        </Row>
      </Group>
      <Group fill title="CountList" stories={CountListStories as StoryModule} />
      <Group fill title="LoadingRows" stories={LoadingRowsStories as StoryModule} />
      <Group fill title="RecordList / RecordRow" stories={RecordListStories as StoryModule}>
        <Text token="small" tone="muted">
          RecordRow on its own:
        </Text>
        <View role="list">
          <RecordRow number="H.R. 11270" title="Farm, Food, and National Security Act of 2026" href="/bill/119/hr/11270" meta="Glenn Thompson (R-PA)" status="Passed House" date="Dec 11" />
        </View>
      </Group>
      <Group fill title="DivergingBars" stories={DivergingBarsStories as StoryModule}>
        <DivergingBars rows={DIVERGING} leftLabel="Democrats" rightLabel="Republicans" middleLabel="Area" leftColor="var(--c-D)" rightColor="var(--c-R)" caption="Bills by party" />
      </Group>
      <Group fill title="ShareBars" stories={ShareBarsStories as StoryModule}>
        <ShareBars
          color="var(--mark)"
          barLabel="Oregon"
          lineNote="The line marks the share for the whole Congress."
          scale={0.2}
          rows={[
            { key: 'h', label: 'Health', value: 0.12, mark: 0.09, text: <Text token="control" tone="muted" num>12% vs 9%</Text> },
            { key: 'a', label: 'Armed Forces and National Security', value: 0.08, mark: 0.1 },
          ]}
        />
      </Group>
      <Group fill title="PartySplit" stories={PartySplitStories as StoryModule} />
      <Group fill title="StateTileMap" stories={StateTileMapStories as StoryModule} />
      <Group fill title="StatTiles" stories={StatTilesStories as StoryModule} />
      <Group fill title="PageTitle" stories={PageTitleStories as StoryModule} />
      <Group fill title="MeetingCalendar" stories={MeetingCalendarStories as StoryModule} />
      <Group fill title="ActionList" stories={ActionListStories as StoryModule} />
      <Group fill title="ProgressSteps" stories={ProgressStepsStories as StoryModule} />
      <Group fill title="RecordHero" stories={RecordHeroStories as StoryModule} />
      <Group fill title="BarList" stories={BarListStories as StoryModule} />
      <Group fill title="VoteTotals" stories={VoteTotalsStories as StoryModule} />
      <Group fill title="VoteList" stories={VoteListStories as StoryModule}>
        <Text token="small" tone="muted">
          Beside a filter column (stacked):
        </Text>
        <VoteList stacked votes={VoteListStories.default.args.votes.slice(0, 2)} />
      </Group>
      <Group fill title="PartyVoteTable" stories={PartyVoteTableStories as StoryModule}>
        <Text token="small" tone="muted">
          With large system text:
        </Text>
        <PartyVoteTable stacked parties={PartyVoteTableStories.default.args.parties} />
      </Group>
    </>
  );
}

export function ComponentGallery({ only }: { only?: string[] }) {
  const t = useTheme();
  return (
    <OnlyContext value={only?.length ? only : null}>
    <Screen>
      <ScrollView contentContainerStyle={{ padding: t.spacing.card, paddingBottom: 48, maxWidth: 960, width: '100%', alignSelf: 'center' }}>
        <Text token="displaySm" family="serif" accessibilityRole="header">
          Components
        </Text>
        <Text tone="muted" style={{ marginBottom: 12 }}>
          @congress/ui on {t.wide ? 'a wide screen' : 'a phone'}, {t.scheme} scheme. Switch the system appearance to check the other.
        </Text>
        <Interactive />
        <Presentational />
      </ScrollView>
    </Screen>
    </OnlyContext>
  );
}
