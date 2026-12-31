import { useEffect, useRef, type ComponentRef, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import type { FPBill, FPMember } from '@congress/core/fingerprint';
import { currentCongress, displayName, fmtDate, label as billLabel, PAGE_SIZE, PARTY_NAME, STATES, type PartyKey } from '@congress/core/format';
import { billHref } from '@congress/core/routes';
import { useFingerprintView, type FingerprintParams } from '@congress/core/views/fingerprint';
import { Button, ComboBox, LinkButton, Loading, Pagination, Party, ProgressBar, SegmentedControl, Select } from '@congress/ui';
import { Text, useTheme } from '@congress/ui/native';
import { ErrorBox } from '~/components/common';
import { BillStage } from '../bills';
import { ago, Breadcrumbs, KeyRequired, LegendItems, NothingYet, PageHeader, Panel, PanelHead, RowLink, rowStyle, ScreenScroll, TextLink, useClock, useScrollTo } from '../kit';
import { ByParty, Compare, Delegation, ShareOfAreas, StateMap } from './panels';
import { FingerprintCharts } from './shared';

// /fingerprint/{congress}?party=&state=&chamber=&area=&offset=: the legislative
// fingerprint of a whole Congress, a party, a state's delegation, or a party within a
// state. useFingerprintView (@congress/core/views/fingerprint) drawn natively, at parity
// with apps/web/components/fingerprint/FingerprintView.tsx.

export function FingerprintScreen(props: FingerprintParams) {
  const v = useFingerprintView(props);
  return (
    <ScreenScroll title="Fingerprint" testID="fingerprint-screen">
      <FingerprintBody v={v} area={props.area} />
    </ScreenScroll>
  );
}

function ScopeField({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View style={{ gap: 6 }}>
      <Text token="label" tone="muted" caps hidden>
        {label}
      </Text>
      {children}
    </View>
  );
}

function FingerprintBody({ v, area }: { v: ReturnType<typeof useFingerprintView>; area: string }) {
  const t = useTheme();
  const { congress, scope, offset, demo, now, q, progress, crumbs, head, cName, chamberName, sName, href, go } = v;
  const { party, state, chamber } = scope;
  const clock = useClock();
  const scrollTo = useScrollTo();
  const listRef = useRef<ComponentRef<typeof View>>(null);
  const ready = !!v.view;

  // A deep link or a tile pick with ?area= scrolls to that area's bills once loaded.
  useEffect(() => {
    if (area && ready) {
      const id = setTimeout(() => scrollTo(listRef), 300);
      return () => clearTimeout(id);
    }
  }, [area, ready, scrollTo]);

  const scopeBar = (
    <Panel label="Scope" style={{ gap: 16 }}>
      <Select label="Congress" options={v.congressOptions} value={String(congress)} onChange={(c) => go({ congress: Number(c) })} />
      <View style={{ gap: 6 }}>
        <ComboBox
          label="State"
          options={[{ id: '', label: 'All states' }, ...Object.entries(STATES).map(([id, label]) => ({ id, label }))]}
          value={state}
          onChange={(s) => go({ state: s })}
          placeholder="All states"
        />
        {state ? (
          <TextLink href={href({ state: '', area: '', offset: 0 })} token="control" weight={400}>
            All states
          </TextLink>
        ) : null}
      </View>
      <ScopeField label="Party">
        <SegmentedControl
          aria-label="Party"
          options={[
            ['all', 'All'],
            ['D', t.wide ? 'Democrats' : 'Dem.'],
            ['R', t.wide ? 'Republicans' : 'Rep.'],
            ['I', t.wide ? 'Independents' : 'Ind.'],
          ]}
          value={party || 'all'}
          onChange={(p) => go({ party: p === 'all' ? '' : (p as PartyKey) })}
        />
      </ScopeField>
      <ScopeField label="Chamber">
        <SegmentedControl
          aria-label="Chamber"
          options={[
            ['all', 'Both'],
            ['house', 'House'],
            ['senate', 'Senate'],
          ]}
          value={chamber || 'all'}
          onChange={(c) => go({ chamber: c === 'all' ? '' : (c as 'house' | 'senate') })}
        />
      </ScopeField>
    </Panel>
  );

  const top = (
    <>
      <Breadcrumbs items={crumbs} />
      <PageHeader
        eyebrow={head.eyebrow}
        title={head.title}
        blurb={head.blurb}
        actions={
          <TextLink href={head.action[1]} token="control">
            {head.action[0]}
          </TextLink>
        }
      />
      {scopeBar}
    </>
  );

  if (demo)
    return (
      <>
        {top}
        <Panel>
          <KeyRequired what="The legislative fingerprint of a Congress" />
        </Panel>
      </>
    );
  if (q.error)
    return (
      <>
        {top}
        <Panel>
          <ErrorBox error={q.error} />
          <View style={{ alignSelf: 'flex-start' }}>
            <Button onPress={v.retry}>Try again</Button>
          </View>
        </Panel>
      </>
    );
  if (q.loading || !v.view)
    return (
      <>
        {top}
        <Panel>
          {progress?.total ? (
            <ProgressBar
              label={`Building the ${cName}’s fingerprint from each member’s sponsored bills…`}
              value={progress.done}
              max={progress.total}
              valueLabel={`${progress.done.toLocaleString()} of ${progress.total.toLocaleString()} members`}
            />
          ) : (
            <Loading msg={progress ? 'Listing the members of this Congress…' : 'Loading the fingerprint…'} />
          )}
          {progress ? (
            <Text token="small" tone="muted">
              The first load of a Congress reads every member’s sponsored legislation from congress.gov, which can take ten minutes; you can leave this screen and come back. After that it’s cached on the server ({congress === currentCongress() ? 'for a day' : 'for 30 days'}).
            </Text>
          ) : null}
        </Panel>
      </>
    );

  if (v.notYet)
    return (
      <>
        {top}
        <Panel>
          <NothingYet {...v.notYet} />
        </Panel>
      </>
    );

  const { fp, members, bills, congressBills, items, total, kpis, split, picked, areaBills, partyBase } = v.view;
  const stateHref = (s: string) => href({ state: s, area: '', offset: 0 });

  return (
    <>
      {top}
      <View accessibilityLabel="Totals" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.wide ? 16 : 12 }}>
        {kpis.map(([n, label, sub]) => (
          <View
            key={label}
            accessible
            accessibilityLabel={`${n} ${label}, ${sub}`}
            style={[{ flexGrow: 1, flexBasis: t.wide ? 200 : '45%', gap: 2, borderWidth: StyleSheet.hairlineWidth, borderColor: t.colors.border, backgroundColor: t.colors.surface, borderRadius: t.radii.card, paddingHorizontal: t.wide ? 24 : 16, paddingVertical: t.wide ? 20 : 16 }, t.shadow.card]}
          >
            <Text token="displayMd" weight={700} num>
              {n}
            </Text>
            <Text weight={500}>{label}</Text>
            <Text token="small" tone="muted">
              {sub}
            </Text>
          </View>
        ))}
      </View>

      <Panel label="By policy area">
        <PanelHead
          title="By policy area"
          blurb={`Tile size is the number of bills${split ? '; the strip along each tile’s foot splits it by sponsor party' : ''}. Tap a tile, then Open, to list its bills.`}
          aside={
            split ? (
              <LegendItems
                items={[
                  { label: 'Democrats', color: 'var(--c-D)', shape: 'square' },
                  { label: 'Republicans', color: 'var(--c-R)', shape: 'square' },
                  { label: 'Independents', color: 'var(--c-I)', shape: 'square' },
                ]}
              />
            ) : undefined
          }
        />
        {total ? (
          <FingerprintCharts items={items} congress={congress} now={now} picked={picked} split={split} height={t.wide ? 380 : 300} scopeNote="this scope’s" onPick={v.pickArea} />
        ) : (
          <Text tone="muted">No bills or resolutions in this scope.</Text>
        )}
      </Panel>

      {picked && (
        <View ref={listRef} collapsable={false}>
          <Panel padded={false} label={`${picked} bills`}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: t.colors.border, paddingHorizontal: 20, paddingVertical: 14 }}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text token="heading" accessibilityRole="header">
                  {picked}{' '}
                  <Text token="heading" weight={400} tone="muted" num>
                    · {areaBills.length.toLocaleString()} bills
                  </Text>
                </Text>
                <Text token="small" tone="muted">
                  {v.scopeLabel}
                </Text>
              </View>
              <LinkButton href={href({ area: '', offset: 0 })} routerOptions={{ scroll: false }}>
                Close
              </LinkButton>
            </View>
            {areaBills.slice(offset, offset + PAGE_SIZE).map((b, i) => (
              <AreaBill key={`${b.type}${b.number}`} b={b} first={i === 0} sponsor={fp.members[b.member]} congress={congress} />
            ))}
            <View style={{ borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.colors.border, padding: 12 }}>
              <Pagination offset={offset} size={PAGE_SIZE} total={areaBills.length} hrefFor={(o) => href({ area: picked, offset: o })} />
            </View>
          </Panel>
        </View>
      )}

      {!party && !state && (
        <>
          <ByParty fp={fp} bills={bills} partyHref={(p) => href({ party: p, area: '', offset: 0 })} />
          <StateMap fp={fp} members={members} bills={bills} party="" stateHref={stateHref} />
        </>
      )}
      {party && !state && (
        <>
          <ShareOfAreas fp={fp} party={party} bills={bills} all={congressBills} />
          <StateMap fp={fp} members={members} bills={bills} party={party} stateHref={stateHref} />
        </>
      )}
      {state ? (
        <View style={{ flexDirection: t.wide ? 'row' : 'column', gap: 24, alignItems: 'flex-start' }}>
          <View style={{ flex: t.wide ? 1 : undefined, alignSelf: 'stretch' }}>
            <Delegation fp={fp} title={party ? `${sName} ${PARTY_NAME[party]}` : 'Delegation'} members={members} bills={bills} />
          </View>
          <View style={{ flex: t.wide ? 1 : undefined, alignSelf: 'stretch' }}>
            <Compare
              fp={fp}
              title={party ? `Compared with all ${PARTY_NAME[party]}` : `Compared with the whole ${chamberName || 'Congress'}`}
              who={party ? `${sName} ${PARTY_NAME[party]}` : sName}
              against={party ? `all ${PARTY_NAME[party]}` : `the whole ${chamberName || 'Congress'}`}
              bills={bills}
              base={partyBase}
            />
          </View>
        </View>
      ) : null}

      <View style={{ gap: 8 }}>
        <Text token="small" tone="muted">
          Built from each member’s sponsored legislation on congress.gov
          {/* v8 ignore next -- the footer only draws once the aggregate is loaded, and a loaded one always has its fetch time */}
          {v.at ? ` · updated ${ago(v.at, clock)}` : ''}. Each bill has one sponsor, whose party and state it counts under; stages are read from its latest action.
        </Text>
        <View style={{ alignSelf: 'flex-start' }}>
          <Button variant="quiet" onPress={v.rebuild}>
            Rebuild
          </Button>
        </View>
      </View>
    </>
  );
}

function AreaBill({ b, sponsor, congress, first }: { b: FPBill; sponsor: FPMember; congress: number; first: boolean }) {
  const t = useTheme();
  const name = billLabel(b.type, b.number);
  const tag = [sponsor.party, sponsor.state, sponsor.chamber === 'House' && sponsor.district ? sponsor.district : null].filter(Boolean).join('-');
  return (
    <RowLink
      href={billHref(congress, b.type, b.number)}
      testID="bill-row"
      label={`${name}: ${b.title}. Introduced ${fmtDate(b.introduced)} by ${displayName(sponsor.name)}, ${tag}. ${b.stage}`}
      style={rowStyle(t, first)}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Text weight={700} tone="accent" num>
          {name}
        </Text>
        <View style={{ marginLeft: 'auto' }}>
          <BillStage stage={b.stage} />
        </View>
      </View>
      <Text weight={500}>{b.title}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 8 }}>
        <Text token="small" tone="muted">
          Introduced {fmtDate(b.introduced)} by {displayName(sponsor.name)}
        </Text>
        <Party style={{ alignSelf: 'center' }} party={sponsor.party}>{tag}</Party>
      </View>
    </RowLink>
  );
}
