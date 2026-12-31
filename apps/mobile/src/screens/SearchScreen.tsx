import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { sponsorName, sponsorTag } from '@congress/core/bills';
import { day, label, ordinal } from '@congress/core/format';
import { citation, congressGovSearch, describe, hrefOf, type Reading } from '@congress/core/search';
import { useDemoKey } from '@congress/core/store';
import { recentCongresses, SEARCH_EXAMPLES, SEARCH_RECENT, useBillLookup, useMemberMatches, useSearch } from '@congress/core/views/search';
import { Button, Loading, Party, SearchField } from '@congress/ui';
import { MIN_TOUCH, Text, useLargeText, useTheme, keepTags } from '@congress/ui/native';
import { ErrorBox } from '~/components/common';
import { rowLabel } from './bills';
import { CapsHead, CongressPicker, Eyebrow, NothingYet, Panel, RowLink, ScreenScroll, TextLink, useOpen } from './kit';

// /search?q=&congress=: the API has no full-text search, so the query is read as the
// records it could name (@congress/core/search). useSearch / useBillLookup /
// useMemberMatches (@congress/core/views/search) drawn natively, at parity with
// apps/web/components/views/SearchView.tsx. One record with its Congress opens directly.

export function SearchScreen(props: { q: string; congress: number }) {
  const t = useTheme();
  const s = useSearch(props);
  const { q, congress, readings, direct, value, setValue } = s;

  const examples = (
    <Panel>
      <Text token="title" family="serif" accessibilityRole="header">
        What you can type
      </Text>
      {SEARCH_EXAMPLES.map((f) => (
        <View key={f.what} style={{ gap: 2, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.colors.border, paddingTop: 10 }}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 12, rowGap: 2 }}>
            {f.ex.map((ex) => (
              <ExampleLink key={ex} href={s.exampleHref(ex)} text={ex.length > 40 ? 'https://www.congress.gov/bill/…' : ex} />
            ))}
          </View>
          <Text token="small" tone="muted">
            {f.what}
          </Text>
        </View>
      ))}
    </Panel>
  );

  return (
    <ScreenScroll title="Search" testID="search-screen">
      <View style={{ flexDirection: t.wide ? 'row' : 'column', gap: 24, alignItems: 'flex-start' }}>
        <View style={{ flex: t.wide ? 1 : undefined, alignSelf: 'stretch', gap: 20 }}>
          <Panel>
            <Eyebrow>Go to a record</Eyebrow>
            <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
              <View style={{ flex: 1 }}>
                <SearchField
                  aria-label="Go to a record"
                  value={value}
                  onChange={setValue}
                  onSubmit={s.submit}
                  placeholder="H.R. 3684, a member, or a congress.gov link"
                  autoComplete="off"
                  autoFocus={!q}
                />
              </View>
              <Button variant="primary" onPress={s.submit} testID="search-go">
                Go
              </Button>
            </View>
            {q && readings.length > 0 ? (
              <Text token="control" tone="muted">
                Read as{' '}
                {readings.map((x, i) => (
                  <Text key={i} token="control" tone="muted">
                    {i > 0 ? ' or ' : ''}
                    <Text token="control" weight={700}>
                      {describe(x)}
                    </Text>
                  </Text>
                ))}
                {s.listed ? `, no Congress given, so the ${SEARCH_RECENT} most recent Congresses up to the ${ordinal(congress)} are listed` : ''}.
              </Text>
            ) : null}
            <CongressPicker path="/search" congress={congress} />
          </Panel>
          {direct ? (
            <Loading msg={`Opening ${citation(readings[0])}…`} />
          ) : (
            <>
              {readings.map((r, i) => (
                <Result key={i} r={r} congress={congress} q={q} />
              ))}
              {q && !readings.length ? <NoMatch q={q} /> : null}
            </>
          )}
        </View>
        <View style={{ width: t.wide ? 380 : undefined, alignSelf: 'stretch' }}>{examples}</View>
      </View>
    </ScreenScroll>
  );
}

function ExampleLink({ href, text }: { href: string; text: string }) {
  const open = useOpen();
  return (
    <Pressable accessibilityRole="link" accessibilityLabel={`Search for ${text}`} onPress={() => open(href)} style={{ minHeight: 32, justifyContent: 'center' }}>
      <Text token="control" weight={600} tone="accent" style={{ fontFamily: 'Menlo' }}>
        {text}
      </Text>
    </Pressable>
  );
}

// ---------- results ----------

function ResultCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Panel padded={false}>
      <CapsHead>{title}</CapsHead>
      <View>{children}</View>
    </Panel>
  );
}

function Result({ r, congress, q }: { r: Reading; congress: number; q: string }) {
  const demoKey = useDemoKey();
  switch (r.kind) {
    case 'bill':
      return (
        <ResultCard title={`Bills · ${citation(r)}`}>
          {/* v8 ignore next -- a bill with its Congress is opened directly by useSearch, so this list is always the recent Congresses */}
          {(r.congress ? [r.congress] : recentCongresses(congress)).map((c, i) =>
            demoKey ? (
              <LinkRow key={c} first={i === 0} href={hrefOf(r, c)} lead={ordinal(c)} text={`${citation(r)} in the ${ordinal(c)} Congress`} sub="Details are skipped on the demo key." />
            ) : (
              <BillLookup key={c} first={i === 0} r={r} congress={c} />
            ),
          )}
        </ResultCard>
      );
    case 'amendment':
      return (
        <ResultCard title={`Amendments · ${citation(r)}`}>
          {/* v8 ignore next -- an amendment with its Congress is opened directly by useSearch, so this list is always the recent Congresses */}
          {(r.congress ? [r.congress] : recentCongresses(congress)).map((c, i) => (
            <LinkRow key={c} first={i === 0} href={hrefOf(r, c)} lead={ordinal(c)} text={`${citation(r)} in the ${ordinal(c)} Congress`} />
          ))}
        </ResultCard>
      );
    case 'nomination':
      return (
        <ResultCard title="Nominations">
          <LinkRow first href={hrefOf(r)} lead={ordinal(r.congress)} text={citation(r)} sub={describe(r)} />
        </ResultCard>
      );
    /* v8 ignore start -- treaty and link readings are always a single reading, which useSearch opens directly instead of rendering */
    case 'treaty':
      return (
        <ResultCard title="Treaties">
          <LinkRow first href={hrefOf(r)} lead={ordinal(r.congress)} text={citation(r)} />
        </ResultCard>
      );
    /* v8 ignore stop */
    case 'vote':
      return (
        <ResultCard title={`${r.chamber} roll calls`}>
          <LinkRow first href={hrefOf(r)} lead={`${ordinal(r.congress)} · ${r.session === 1 ? '1st' : '2nd'} sess.`} text={`${r.chamber} roll call ${r.roll}`} sub={describe(r)} />
        </ResultCard>
      );
    /* v8 ignore start -- a lone link reading is opened directly, never rendered */
    case 'link':
      return (
        <ResultCard title="Link">
          <LinkRow first href={r.href} lead="Opens" text={r.text} />
        </ResultCard>
      );
    /* v8 ignore stop */
    case 'external':
      return (
        <Panel>
          <Text token="control" weight={600}>
            This app has no page for that link.
          </Text>
          <TextLink href={r.href} token="control" external>
            Open it on congress.gov
          </TextLink>
        </Panel>
      );
    case 'state':
      return (
        <ResultCard title="Members by state">
          <LinkRow first href={hrefOf(r)} lead={r.code} text={`Members from ${r.name}`} />
        </ResultCard>
      );
    case 'member':
      return demoKey ? (
        <Panel>
          <Text token="control" weight={600}>
            Searching members by name needs a congress.gov API key.
          </Text>
          <TextLink href="/members" token="control">
            Browse members by state
          </TextLink>
        </Panel>
      ) : (
        <MemberMatches name={r.name} congress={congress} q={q} />
      );
  }
}

function LinkRow({ href, lead, text, sub, aside, first, a11y }: { href: string | null; lead: string; text: ReactNode; sub?: ReactNode; aside?: ReactNode; first: boolean; a11y?: string }) {
  const t = useTheme();
  // The lead takes a column of its own only where its words fit it.
  const large = useLargeText();
  const wide = t.wide && !large;
  const textLabel = typeof text === 'string' ? text : '';
  const subLabel = typeof sub === 'string' ? sub : '';
  return (
    <RowLink
      href={href}
      label={a11y ?? [lead, textLabel, subLabel].filter(Boolean).join('. ')}
      testID="search-row"
      style={{ flexDirection: wide ? 'row' : 'column', alignItems: wide ? 'center' : 'stretch', gap: wide ? 14 : 4, borderTopWidth: first ? 0 : StyleSheet.hairlineWidth, borderTopColor: t.colors.border, paddingHorizontal: 20, paddingVertical: 14, minHeight: MIN_TOUCH }}
    >
      {wide ? (
        <Text token="control" tone="muted" num style={{ width: 120 }}>
          {lead}
        </Text>
      ) : (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Text token="small" tone="muted" num style={{ flex: 1 }}>
            {lead}
          </Text>
          {aside}
        </View>
      )}
      <View style={{ flex: wide ? 1 : undefined, gap: 2 }}>
        {typeof text === 'string' ? <Text weight={500}>{text}</Text> : text}
        {sub ? (
          typeof sub === 'string' ? (
            <Text token="small" tone="muted">
              {keepTags(sub)}
            </Text>
          ) : (
            sub
          )
        ) : null}
      </View>
      {wide ? aside : null}
    </RowLink>
  );
}

// A bill number in one Congress, looked up for its title, sponsor and status sentence.
function BillLookup({ r, congress, first }: { r: Extract<Reading, { kind: 'bill' }>; congress: number; first: boolean }) {
  const { q, bill, missing, law, status } = useBillLookup(r, congress);
  if (q.isLoading)
    return (
      <LinkRow
        first={first}
        href={null}
        lead={ordinal(congress)}
        text={
          <Text tone="muted" weight={500}>
            Looking up {citation(r)}…
          </Text>
        }
      />
    );
  if (!bill)
    return (
      <LinkRow
        first={first}
        href={missing ? null : hrefOf(r, congress)}
        lead={ordinal(congress)}
        text={missing ? `No ${citation(r)} in the ${ordinal(congress)} Congress` : `${citation(r)} in the ${ordinal(congress)} Congress`}
        sub={!missing && q.error ? <ErrorBox error={q.error} /> : undefined}
      />
    );
  const s = bill.sponsors?.[0];
  const sponsor = s && `${sponsorName(s)} (${sponsorTag(s)})`;
  // A law keeps its number after the sentence.
  const date = day(bill.latestAction?.actionDate);
  const title = bill.title || label(r.type, r.number);
  return (
    <LinkRow
      first={first}
      href={hrefOf(r, congress)}
      lead={ordinal(congress)}
      text={title}
      sub={[sponsor, status?.text, law, date].filter(Boolean).join(' · ')}
      a11y={rowLabel([ordinal(congress), bill.title ? `${label(r.type, r.number)}: ${title}` : title, status?.text, sponsor, law, date])}
    />
  );
}

// The API has no name search: match the selected Congress's member list.
function MemberMatches({ name, congress, q }: { name: string; congress: number; q: string }) {
  const t = useTheme();
  const members = useMemberMatches(name, congress);
  if (members.loading) return <Loading msg={`Searching members of the ${ordinal(congress)} Congress…`} />;
  if (members.error) return <ErrorBox error={members.error} />;
  if (members.notYet)
    return (
      <Panel>
        <NothingYet {...members.notYet} />
      </Panel>
    );
  if (!members.total) return <NoMatch q={q} what={`No members of the ${ordinal(congress)} Congress match`} />;
  return (
    <ResultCard title={`Members · ${ordinal(congress)} Congress`}>
      {members.rows.map((m, i) => (
        <LinkRow key={m.key} first={i === 0} href={m.href} lead={m.chamber || ''} text={m.name} sub={m.sub} aside={<Party style={{ alignSelf: 'center' }} party={m.party}>{m.tag}</Party>} />
      ))}
      {members.total > 30 && (
        <View style={{ borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.colors.border, paddingHorizontal: 20, paddingVertical: 12 }}>
          <Text token="small" tone="muted">
            Showing 30 of {members.total}.{' '}
            <TextLink href="/members" token="small" weight={400}>
              Browse all members
            </TextLink>
          </Text>
        </View>
      )}
    </ResultCard>
  );
}

function NoMatch({ q, what = 'Nothing here matches' }: { q: string; what?: string }) {
  return (
    <Panel>
      <Text token="control" weight={600}>
        {what} “{q}”.
      </Text>
      <Text token="control" tone="muted">
        The API has no full-text search.
      </Text>
      <TextLink href={congressGovSearch(q)} token="control" external>
        {`Search congress.gov for “${q}”`}
      </TextLink>
    </Panel>
  );
}
