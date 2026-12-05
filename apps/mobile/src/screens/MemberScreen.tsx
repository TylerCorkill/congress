import { useRef, type ComponentRef } from 'react';
import { StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import type { SponsoredItem } from '@congress/api/types';
import { ordinal, type PartyKey } from '@congress/core/format';
import { FILTER_PAGE, useMember, useMemberFingerprint, type MemberParams, type MemberTab } from '@congress/core/views/member';
import { Avatar, Button, Empty, Loading, Pagination, Party, Select, Tab, TabList, TabPanel, Tabs } from '@congress/ui';
import { Text, useTheme } from '@congress/ui/native';
import { ErrorBox } from '~/components/common';
import { BillItem } from './bills';
import { FingerprintCharts } from './fingerprint/shared';
import { AsideCard, Breadcrumbs, DetailHeader, DetailLayout, KeyRequired, LinkedRecords, OpenOn, Panel, PanelHead, ScreenScroll, SourceCard, TextLink, useScrollTo } from './kit';

// A member (/member/{id}?tab=&offset=&fp=): useMember / useMemberFingerprint
// (@congress/core/views/member) drawn natively, at parity with
// apps/web/components/views/MemberView.tsx: the portrait and facts, terms, linked records,
// the legislative fingerprint (whole career by default, or one Congress), and the
// Sponsored / Cosponsored tabs, which a fingerprint tile swaps for that area's bills.

export function MemberScreen(props: MemberParams) {
  const v = useMember(props);
  return (
    <ScreenScroll title={v.member?.name ?? props.id} onRefresh={v.refresh} refreshing={v.refreshing} testID="member-screen">
      <Breadcrumbs items={v.crumbs} />
      {v.status === 'loading' ? <Loading msg="Loading member…" /> : !v.member ? <ErrorBox error={v.error} /> : <MemberBody v={v} />}
    </ScreenScroll>
  );
}

type V = ReturnType<typeof useMember>;

function MemberBody({ v }: { v: V }) {
  const t = useTheme();
  const scrollTo = useScrollTo();
  const tabsRef = useRef<ComponentRef<typeof View>>(null);
  const { id, tab, offset, fp, demoKey, listQ, filtered } = v;
  const { m, name, last, senator, chamberName, since, party, spans, addr, photo, bills, total, sponsoredCount } = v.member!;

  return (
    <>
      <Panel>
        <DetailHeader
          lead={
            photo ? (
              // Official portraits are 4:5; the initials fallback is the round Avatar.
              <Image source={{ uri: photo }} accessibilityIgnoresInvertColors style={{ width: 120, height: 148, borderRadius: t.radii.control, backgroundColor: t.colors.surface2 }} contentFit="cover" cachePolicy="memory-disk" />
            ) : (
              <Avatar name={name} size="lg" />
            )
          }
          eyebrow={v.member!.eyebrow}
          title={name}
          sub={
            <>
              {party ? <Party style={{ alignSelf: 'center' }} party={party} /> : null}
              {!senator && last.district != null ? <Text token="control">{last.district ? `District ${last.district}` : 'At-large'}</Text> : null}
              {since ? (
                <Text token="control">
                  {m.currentMember ? 'In' : 'Served in'} the {chamberName} since <Text token="control" num>{String(since)}</Text>
                </Text>
              ) : null}
              {m.officialWebsiteUrl ? (
                <TextLink href={m.officialWebsiteUrl} token="control" weight={400} external>
                  Official website
                </TextLink>
              ) : null}
              {addr?.officeAddress ? <Text token="control">{addr.officeAddress}</Text> : null}
              {addr?.phoneNumber ? (
                <TextLink href={`tel:${addr.phoneNumber.replace(/[^\d+]/g, '')}`} token="control" weight={400}>
                  {addr.phoneNumber}
                </TextLink>
              ) : null}
            </>
          }
          actions={<OpenOn url={`https://www.congress.gov/member/${id}`} />}
        />
      </Panel>
      <DetailLayout
        aside={
          <>
            {spans.length > 0 && (
              <AsideCard title="Terms">
                {spans.map((s, i) => (
                  <View
                    key={i}
                    accessible
                    style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 12, paddingVertical: 8, borderTopWidth: i ? StyleSheet.hairlineWidth : 0, borderTopColor: t.colors.surface2 }}
                  >
                    <Text token="control" weight={600}>
                      {s.chamber}
                      {s.chamber === 'House' && s.district != null ? (
                        <Text token="control" tone="muted">
                          {' '}
                          · {s.district ? `District ${s.district}` : 'At-large'}
                        </Text>
                      ) : null}
                    </Text>
                    <Text token="control" tone="muted" num style={{ marginLeft: 'auto' }}>
                      {s.start}–{s.end ?? 'present'}
                    </Text>
                    {s.first != null ? (
                      <Text token="small" tone="muted" num style={{ width: '100%' }}>
                        {s.first === s.last ? `${ordinal(s.first)} Congress` : `${ordinal(s.first)}–${ordinal(s.last!)} Congress`}
                      </Text>
                    ) : null}
                  </View>
                ))}
              </AsideCard>
            )}
            <LinkedRecords groups={v.member!.linked} />
            <SourceCard apiPath={`member/${id}`} />
          </>
        }
      >
        {sponsoredCount > 0 &&
          (demoKey ? (
            <Panel>
              <PanelHead title="Legislative fingerprint" />
              <KeyRequired what="The legislative fingerprint" />
            </Panel>
          ) : (
            <Fingerprint
              id={id}
              total={sponsoredCount}
              state={v.member!.stateCode}
              party={v.member!.partyKey}
              fp={fp}
              onCongress={v.setFingerprintCongress}
              picked={v.fpPick}
              onPick={(key, list, note) => {
                v.pick(key, list, note);
                if (key) setTimeout(() => scrollTo(tabsRef), 50);
              }}
            />
          ))}
        <View ref={tabsRef} collapsable={false}>
          <Panel padded={false} label="Legislation">
            <Tabs selectedKey={filtered ? 'sponsored' : tab} onSelectionChange={(k) => v.setTab(k as MemberTab)}>
              <TabList aria-label="Legislation">
                {(['sponsored', 'cosponsored'] as MemberTab[]).map((k) => (
                  <Tab key={k} id={k} count={v.member!.tabCounts[k].toLocaleString()}>
                    {k === 'sponsored' ? 'Sponsored' : 'Cosponsored'}
                  </Tab>
                ))}
              </TabList>
              {(['sponsored', 'cosponsored'] as MemberTab[]).map((k) => (
                <TabPanel key={k} id={k}>
                  {filtered ? (
                    <>
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: t.colors.border, paddingHorizontal: 20, paddingVertical: 14 }}>
                        <Text token="small" style={{ flex: 1 }}>
                          {filtered.note}
                        </Text>
                        <Button onPress={v.clearPick} testID="show-all">
                          Show all
                        </Button>
                      </View>
                      {filtered.bills.slice(0, filtered.shown).map((b, i) => (
                          <BillItem
                            key={`${b.congress}-${b.type}-${b.number}`}
                            first={i === 0}
                            b={{
                              ...b,
                              /* v8 ignore next -- the member hooks keep only items that have a type */
                              type: b.type ?? undefined,
                              latestAction: b.latestAction ?? undefined,
                            }}
                          />
                        ))}
                      {filtered.bills.length > filtered.shown && (
                        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.colors.border, paddingHorizontal: 20, paddingVertical: 12 }}>
                          <Text token="small" tone="muted" num style={{ flex: 1 }}>
                            Showing {filtered.shown.toLocaleString()} of {filtered.bills.length.toLocaleString()}
                          </Text>
                          <Button onPress={v.showMore}>{`Show ${Math.min(FILTER_PAGE, filtered.bills.length - filtered.shown).toLocaleString()} more`}</Button>
                        </View>
                      )}
                    </>
                  ) : listQ.isFetching && !listQ.data ? (
                    <Loading />
                  ) : listQ.error ? (
                    <ErrorBox error={listQ.error} />
                  ) : (
                    <>
                      {bills.length ? (
                        bills.map((b, i) => (
                          <BillItem
                            key={`${b.congress}-${b.type}-${b.number}`}
                            first={i === 0}
                            b={{
                              ...b,
                              /* v8 ignore next -- the member hooks keep only items that have a type */
                              type: b.type ?? undefined,
                              latestAction: b.latestAction ?? undefined,
                            }}
                          />
                        ))
                      ) : (
                        <Empty>No legislation.</Empty>
                      )}
                      <View style={{ borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.colors.border, padding: 12 }}>
                        <Pagination offset={offset} size={v.pageSize} total={total} hrefFor={(o) => v.tabHref(tab, o)} labels={['Newer', 'Older']} numbered={false} />
                      </View>
                    </>
                  )}
                </TabPanel>
              ))}
            </Tabs>
          </Panel>
        </View>
      </DetailLayout>
    </>
  );
}

// Sponsored bills by policy area, where they stand, and when they were introduced: across
// the whole career (fp = 0, the default) or one Congress.
function Fingerprint({
  id,
  total,
  state,
  party,
  fp,
  onCongress,
  picked,
  onPick,
}: {
  id: string;
  total: number;
  state: string;
  party: PartyKey | null;
  fp: number;
  onCongress: (congress: number) => void;
  picked: string | null;
  onPick: (key: string | null, list: SponsoredItem[], note: string) => void;
}) {
  const f = useMemberFingerprint({ id, total, state, party, fp });
  const { q, usable, congress } = f;
  if (q.loading)
    return (
      <Panel>
        <Loading msg={total > 500 ? `Loading ${total.toLocaleString()} sponsored items…` : 'Loading sponsored bills…'} />
      </Panel>
    );
  if (q.error)
    return (
      <Panel>
        <ErrorBox error={q.error} />
      </Panel>
    );
  if (!usable.length) return null;

  const compare = f.compare ? (
    <Text token="small" tone="muted">
      {f.compare.lead}
      {f.compare.links.map((l, i) => (
        <Text key={l.href} token="small" tone="muted">
          {i > 0 ? ' / ' : ''}
          <TextLink href={l.href} token="small" weight={400}>
            {l.label}
          </TextLink>
        </Text>
      ))}
    </Text>
  ) : null;

  return (
    <Panel label="Legislative fingerprint">
      <PanelHead
        title="Legislative fingerprint"
        blurb={f.blurb.replace('Click a tile', 'Tap a tile')}
        aside={
          usable.length > 1 ? (
            <View style={{ flex: 1 }}>
              <Select aria-label="Congress" options={f.congressOptions} value={congress == null ? 'all' : String(congress)} onChange={(c) => onCongress(c === 'all' ? 0 : Number(c))} />
            </View>
          ) : (
            <Text token="small" tone="muted">
              {ordinal(f.oldest)} Congress
            </Text>
          )
        }
      />
      <FingerprintCharts
        items={f.items}
        congress={congress}
        now={f.now}
        picked={picked}
        extra={compare}
        scopeNote={congress == null ? 'all they sponsored' : undefined}
        onCongress={usable.length > 1 ? onCongress : undefined}
        onPick={(k) => {
          if (picked === k) return onPick(null, [], '');
          const { list, note } = f.areaList(k);
          onPick(k, list, note);
        }}
      />
    </Panel>
  );
}
