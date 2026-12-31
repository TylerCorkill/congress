import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useNomination, useTreaty } from '@congress/core/browse/senate';
import { Button, Pill } from '@congress/ui';
import { Text, useTheme } from '@congress/ui/native';
import { SafeHtml } from '~/components/SafeHtml';
import { AsideCard, Breadcrumbs, DetailHeader, DetailLayout, FactList, LinkedRecords, ListPanel, Main, OpenOn, Panel, PanelHead, PanelState, ProgressStrip, SourceCard, TagWrap, useGo } from './kit';
import { ActionsPanel } from './parts';
import { RollCallsPanel } from './RollCalls';

// The Senate section's detail screens (web: components/browse/details/senate.tsx).

// /nomination/{congress}/{id}
export function NominationScreen({ congress, id }: { congress: number; id: string }) {
  const t = useTheme();
  const v = useNomination({ congress, id });
  const { actions, positions, refs } = v;
  return (
    <Main q={{ ...v.q, data: v.m }} msg={`Loading PN${id}…`} notFound="Nomination not found." title={`PN${id}`} refreshing={v.refreshing} onRefresh={v.refresh}>
      {({ n, ...m }) => (
        <>
          <Breadcrumbs items={m.crumbs} />
          <DetailHeader
            eyebrow={m.eyebrow}
            status={
              <>
                <Pill tone={m.status.tone}>{m.status.label}</Pill>
                {m.privileged && <Pill>Privileged</Pill>}
              </>
            }
            title={m.title}
            actions={<OpenOn url={m.site} />}
          />
          <FactList facts={m.facts} />
          {!actions.loading && <ProgressStrip label="Nomination progress" steps={m.steps} />}
          <DetailLayout
            aside={
              <>
                <LinkedRecords groups={m.linked} />
                <SourceCard apiPath={m.apiPath} />
              </>
            }
          >
            {!!n.nominees?.length && (
              <ListPanel title="Nominees">
                <PanelState state={positions} onRetry={v.refresh}>
                  {() =>
                    v.nominees.map((p, i) => (
                      <View key={i} style={{ borderTopWidth: i ? 1 : 0, borderColor: t.colors.border }}>
                        <View style={{ backgroundColor: t.colors.surface2, paddingHorizontal: t.spacing.group, paddingVertical: 8 }}>
                          <Text token="small" weight={700}>
                            {p.title}
                          </Text>
                          {p.sub ? (
                            <Text token="small" tone="muted">
                              {p.sub}
                            </Text>
                          ) : null}
                        </View>
                        {p.people.length ? (
                          p.people.map((x, j) => (
                            <View key={j} accessible style={{ borderTopWidth: j ? 1 : 0, borderColor: t.colors.border, paddingVertical: 10, gap: 2 }}>
                              <Text token="control" weight={700}>
                                {x.name}
                              </Text>
                              {x.where ? (
                                <Text token="control" tone="muted">
                                  {x.where}
                                </Text>
                              ) : null}
                              {x.vice ? (
                                <Text token="control" tone="muted">
                                  {x.vice}
                                </Text>
                              ) : null}
                            </View>
                          ))
                        ) : (
                          <Text token="small" tone="muted" style={{ paddingHorizontal: t.spacing.group, paddingVertical: 10 }}>
                            Named in the description above.
                          </Text>
                        )}
                      </View>
                    ))
                  }
                </PanelState>
              </ListPanel>
            )}
            <RollCallsPanel title={v.votesTitle} refs={refs} loading={actions.loading} note={v.votesNote} />
            {!!n.actions?.count && <ActionsPanel state={actions} congress={congress} onRetry={v.refresh} />}
          </DetailLayout>
        </>
      )}
    </Main>
  );
}

// /treaty/{congress}/{number}[/{suffix}]
export function TreatyScreen({ congress, number, suffix }: { congress: number; number: number; suffix?: string }) {
  const t = useTheme();
  const go = useGo();
  const v = useTreaty({ congress, number, suffix });
  const { actions, refs } = v;
  return (
    <Main q={{ ...v.q, data: v.m }} msg={`Loading ${v.name}…`} notFound="Treaty not found." title={v.name} refreshing={v.refreshing} onRefresh={v.refresh}>
      {({ t: treaty, ...m }) => (
        <>
          <Breadcrumbs items={m.crumbs} />
          <DetailHeader eyebrow={m.eyebrow} status={<Pill tone={m.status.tone}>{m.status.label}</Pill>} title={m.title} sub={m.sub} actions={<OpenOn url={m.site} />} />
          {m.parts.length > 0 && (
            <View accessibilityLabel="Treaty parts" style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
              <Text token="control" tone="muted">
                This treaty was split into parts:
              </Text>
              {m.parts.map((p) => (
                <Pressable
                  key={p.key}
                  accessibilityRole="link"
                  accessibilityState={{ selected: p.current }}
                  onPress={() => !p.current && go(p.href)}
                  style={({ pressed }) => ({
                    minHeight: 44,
                    justifyContent: 'center',
                    paddingHorizontal: 12,
                    borderRadius: t.radii.control,
                    borderWidth: 1,
                    borderColor: p.current ? t.colors.accent : t.colors.borderStrong,
                    backgroundColor: p.current ? t.colors.accentSoft : pressed ? t.colors.surface2 : t.colors.surface,
                  })}
                >
                  <Text token="control" weight={p.current ? 600 : 400} tone={p.current ? 'accent' : 'text'}>
                    {p.label}
                  </Text>
                </Pressable>
              ))}
            </View>
          )}
          <FactList facts={m.facts} />
          {!actions.loading && <ProgressStrip label="Treaty progress" steps={m.steps} />}
          <DetailLayout
            aside={
              <>
                <LinkedRecords groups={m.linked} />
                {m.indexTerms.length > 0 && (
                  <AsideCard title="Index terms">
                    <TagWrap list={m.indexTerms} />
                  </AsideCard>
                )}
                <SourceCard apiPath={m.apiPath} />
              </>
            }
          >
            {m.formal && (
              <Panel>
                <PanelHead title="Formal title" />
                <Text token="bodyLg" family="serif" selectable>
                  {m.formal}
                </Text>
              </Panel>
            )}
            {m.resolution && <ResolutionPanel html={m.resolution} long={m.resolutionLong} />}
            <RollCallsPanel title={v.votesTitle} refs={refs} loading={actions.loading} />
            {!!treaty.actions?.count && <ActionsPanel state={actions} congress={m.actionsCongress} onRetry={v.refresh} />}
          </DetailLayout>
        </>
      )}
    </Main>
  );
}

// The resolution of ratification, folded to a few lines when it's long.
function ResolutionPanel({ html, long }: { html: string; long: boolean }) {
  const t = useTheme();
  const [open, setOpen] = useState(false);
  return (
    <Panel>
      <PanelHead title="Resolution of ratification" />
      <View style={[{ borderLeftWidth: 3, borderColor: t.colors.surface2, paddingLeft: 16 }, long && !open && { maxHeight: 160, overflow: 'hidden' }]}>
        <SafeHtml html={html} family="serif" />
      </View>
      {long && (
        <Button variant="quiet" onPress={() => setOpen((o) => !o)} style={{ alignSelf: 'flex-start' }}>
          {open ? 'Show less' : 'Show all'}
        </Button>
      )}
    </Panel>
  );
}
