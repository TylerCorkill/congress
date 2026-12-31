import { View } from 'react-native';
import { useAmendment } from '@congress/core/browse/amendment';
import { day } from '@congress/core/format';
import { Pill } from '@congress/ui';
import { Text } from '@congress/ui/native';
import { ExtLinks } from '~/components/common';
import { Breadcrumbs, CitedText, DetailHeader, DetailLayout, FactList, LinkedRecords, LinkText, ListPanel, ListRow, Main, OpenOn, Panel, PanelHead, PanelState, SourceCard } from './kit';
import { ActionsPanel, MemberCards } from './parts';
import { RollCallsPanel } from './RollCalls';

// /amendment/{congress}/{type}/{number} (web: components/browse/details/bills.tsx).
export function AmendmentScreen({ congress, type, number }: { congress: number; type: string; number: string }) {
  const v = useAmendment({ congress, type, number });
  const { m: model, actions, cosponsors, amendments, text, refs } = v;
  return (
    <Main q={{ ...v.q, data: model }} msg={`Loading ${v.name}…`} notFound="Amendment not found." title={v.name} refreshing={v.refreshing} onRefresh={v.refresh}>
      {({ a, target, outcome, ...m }) => (
        <>
          <Breadcrumbs items={m.crumbs} />
          <DetailHeader
            eyebrow={m.eyebrow}
            status={outcome && <Pill tone={outcome[1]}>{outcome[0]}</Pill>}
            title={m.title}
            sub={
              target && (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 6 }}>
                  <Text tone="muted">Amends</Text>
                  <LinkText href={target.href} token="body" inline>
                    {target.label}
                  </LinkText>
                  {target.title ? <Text tone="muted">{target.title}</Text> : null}
                </View>
              )
            }
            actions={m.site ? <OpenOn url={m.site} /> : undefined}
          />
          <FactList facts={m.facts} />
          <DetailLayout
            aside={
              <>
                <LinkedRecords groups={m.linked} />
                <SourceCard apiPath={m.apiPath} />
              </>
            }
          >
            {m.description && (
              <Panel>
                <PanelHead title="Description" />
                <Text token="bodyLg" family="serif" selectable>
                  {m.description}
                </Text>
              </Panel>
            )}
            {a.latestAction && (
              <Panel>
                <PanelHead title="Latest action" />
                <CitedText text={a.latestAction.text} congress={congress} date={a.latestAction.actionDate} token="body" lead={`${day(a.latestAction.actionDate)} · `} />
              </Panel>
            )}
            <RollCallsPanel title="Roll-call votes" refs={refs} loading={actions.loading} />
            {!!a.cosponsors?.count && (
              <Panel>
                <PanelHead
                  title="Cosponsors"
                  aside={
                    <Text token="small" tone="muted" num>
                      {a.cosponsors.count.toLocaleString()}
                    </Text>
                  }
                />
                {/* v8 ignore next -- once the list has loaded (not loading, no error) its data is set */}
                <PanelState state={cosponsors} onRetry={v.refresh}>{() => <MemberCards list={cosponsors.data || []} />}</PanelState>
              </Panel>
            )}
            {!!a.amendmentsToAmendment?.count && (
              <ListPanel title="Amendments to this amendment">
                <PanelState state={amendments} onRetry={v.refresh}>
                  {() =>
                    v.amendmentItems.map((x, i) => (
                      <ListRow key={x.key} first={i === 0}>
                        <LinkText href={x.href}>{x.label}</LinkText>
                        {x.text ? <Text token="control">{x.text}</Text> : null}
                        {x.latest ? (
                          <Text token="small" tone="muted">
                            {x.latest}
                          </Text>
                        ) : null}
                      </ListRow>
                    ))
                  }
                </PanelState>
              </ListPanel>
            )}
            {!!a.textVersions?.count && (
              <ListPanel title="Text">
                <PanelState state={{ loading: text.isLoading, error: text.error }} onRetry={v.refresh}>
                  {() =>
                    (text.data?.textVersions || []).map((tv, i) => (
                      <ListRow key={i} first={i === 0} style={{ gap: 8 }}>
                        <Text token="control">
                          <Text token="control" weight={700}>
                            {tv.type || 'Text'}
                          </Text>
                          {`  ${day(tv.date)}`}
                        </Text>
                        <ExtLinks list={tv.formats || []} />
                      </ListRow>
                    ))
                  }
                </PanelState>
              </ListPanel>
            )}
            {!!a.actions?.count && <ActionsPanel state={actions} congress={congress} onRetry={v.refresh} />}
          </DetailLayout>
        </>
      )}
    </Main>
  );
}
