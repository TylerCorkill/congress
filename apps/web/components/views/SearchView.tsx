'use client';

import Link from 'next/link';
import { useId, type ReactNode } from 'react';
import { Button, Party, SearchField } from '@congress/ui';
import { useDemoKey } from '@congress/core/store';
import { sponsorName, sponsorTag } from '@congress/core/bills';
import { day, label, ordinal } from '@congress/core/format';
import { citation, congressGovSearch, describe, hrefOf, type Reading } from '@congress/core/search';
import { recentCongresses, SEARCH_EXAMPLES, SEARCH_RECENT, useBillLookup, useMemberMatches, useSearch } from '@congress/core/views/search';
import { CapsHead, CongressPicker, Eyebrow, Panel, ResultRow } from '../page';
import { ErrorBox, Loading, NothingYet } from '../ui';

// /search?q=: the API has no full-text search, so the query is read as the records it could
// name (@congress/core/search). The readings, the direct jump and the lookups come from
// @congress/core/views/search; this draws them.

const COLS = 'grid-cols-[120px_minmax(0,1fr)_auto]';

export function SearchView(props: { q: string; congress: number }) {
  const s = useSearch(props);
  const { q, congress, readings, direct, value, setValue } = s;
  const labelId = useId();

  return (
    <div className="flex flex-wrap items-start gap-8">
      <section className="flex min-w-0 flex-[999_1_600px] flex-col gap-6">
        <h1 className="sr-only">Search</h1>
        <form
          role="search"
          className="flex flex-col gap-2 rounded-card border border-line bg-surface px-5 py-5 md:px-6"
          onSubmit={(e) => {
            e.preventDefault();
            s.submit();
          }}
        >
          <Eyebrow>
            <span id={labelId}>Go to a record</span>
          </Eyebrow>
          <div className="flex gap-2">
            <SearchField
              aria-labelledby={labelId}
              className="min-w-0 flex-1"
              inputClassName="min-h-12 px-4 text-body-lg"
              value={value}
              onChange={setValue}
              placeholder="H.R. 3684, a member, or a congress.gov link"
              autoComplete="off"
              autoFocus={!q}
            />
            <Button type="submit" variant="primary" className="min-h-12 px-5.5">
              Go
            </Button>
          </div>
          <CongressPicker congress={congress} className="self-start min-w-[180px]" />
          {q && readings.length > 0 && <ReadAs readings={readings} congress={congress} listed={s.listed} />}
        </form>

        {direct ? (
          <Loading msg={`Opening ${citation(readings[0])}…`} />
        ) : (
          <>
            {readings.map((r, i) => (
              <Result key={i} r={r} congress={congress} q={q} />
            ))}
            {q && !readings.length && <NoMatch q={q} />}
          </>
        )}
      </section>

      <aside className="flex max-w-full flex-[1_1_300px] flex-col gap-3.5 rounded-card border border-line bg-surface px-5 py-5 md:max-w-[400px] md:px-6">
        <h2 className="text-title">What you can type</h2>
        {SEARCH_EXAMPLES.map((f) => (
          <div key={f.what} className="flex flex-col gap-0.5 border-t border-line pt-2.5">
            <span className="flex flex-wrap gap-x-3 gap-y-1">
              {f.ex.map((ex) => (
                <Link key={ex} href={s.exampleHref(ex)} className="font-mono text-control font-semibold break-all">
                  {ex.length > 40 ? 'https://www.congress.gov/bill/…' : ex}
                </Link>
              ))}
            </span>
            <span className="text-small text-muted">{f.what}</span>
          </div>
        ))}
      </aside>
    </div>
  );
}

function ReadAs({ readings, congress, listed }: { readings: Reading[]; congress: number; listed: boolean }) {
  return (
    <span className="text-control text-muted">
      Read as{' '}
      {readings.map((x, i) => (
        <span key={i}>
          {i > 0 && ' or '}
          <strong className="text-ink">{describe(x)}</strong>
        </span>
      ))}
      {listed && `, no Congress given, so the ${SEARCH_RECENT} most recent Congresses up to the ${ordinal(congress)} are listed`}
      .
    </span>
  );
}

// ---------- results ----------

function ResultCard({ title, children }: { title: ReactNode; children: ReactNode }) {
  return (
    <Panel padded={false} className="overflow-hidden">
      <CapsHead>{title}</CapsHead>
      <div className="flex flex-col">{children}</div>
    </Panel>
  );
}

function Result({ r, congress, q }: { r: Reading; congress: number; q: string }) {
  const demoKey = useDemoKey();
  switch (r.kind) {
    case 'bill':
      return (
        <ResultCard title={`Bills · ${citation(r)}`}>
          {/* v8 ignore next -- a bill with its Congress is the only reading, so it opens directly and this never renders with r.congress */}
          {(r.congress ? [r.congress] : recentCongresses(congress)).map((c) =>
            demoKey ? (
              <LinkRow key={c} href={hrefOf(r, c)} lead={`${ordinal(c)}`} text={`${citation(r)} in the ${ordinal(c)} Congress`} sub="Details are skipped on the demo key." />
            ) : (
              <BillLookup key={c} r={r} congress={c} />
            ),
          )}
        </ResultCard>
      );
    case 'amendment':
      return (
        <ResultCard title={`Amendments · ${citation(r)}`}>
          {/* v8 ignore next -- an amendment with its Congress is the only reading, so it opens directly and this never renders with r.congress */}
          {(r.congress ? [r.congress] : recentCongresses(congress)).map((c) => (
            <LinkRow key={c} href={hrefOf(r, c)} lead={ordinal(c)} text={`${citation(r)} in the ${ordinal(c)} Congress`} />
          ))}
        </ResultCard>
      );
    case 'nomination':
      return (
        <ResultCard title="Nominations">
          <LinkRow href={hrefOf(r)} lead={ordinal(r.congress)} text={citation(r)} sub={describe(r)} />
        </ResultCard>
      );
    case 'treaty':
      return (
        <ResultCard title="Treaties">
          <LinkRow href={hrefOf(r)} lead={ordinal(r.congress)} text={citation(r)} />
        </ResultCard>
      );
    case 'vote':
      return (
        <ResultCard title={`${r.chamber} roll calls`}>
          <LinkRow href={hrefOf(r)} lead={`${ordinal(r.congress)} · ${r.session === 1 ? '1st' : '2nd'} sess.`} text={`${r.chamber} roll call ${r.roll}`} sub={describe(r)} />
        </ResultCard>
      );
    case 'link':
      return (
        <ResultCard title="Link">
          <LinkRow href={r.href} lead="Opens" text={r.text} />
        </ResultCard>
      );
    case 'external':
      return (
        <Panel className="flex flex-wrap items-baseline gap-x-4 gap-y-2 text-control">
          <span className="font-semibold">This app has no page for that link.</span>
          <a href={r.href} target="_blank" rel="noopener" className="font-medium md:ml-auto">
            Open it on congress.gov ↗
          </a>
        </Panel>
      );
    case 'state':
      return (
        <ResultCard title="Members by state">
          <LinkRow href={hrefOf(r)} lead={r.code} text={`Members from ${r.name}`} />
        </ResultCard>
      );
    case 'member':
      return demoKey ? (
        <Panel className="flex flex-wrap items-baseline gap-x-4 gap-y-2 text-control">
          <span className="font-semibold">Searching members by name needs a congress.gov API key.</span>
          <Link href="/members" className="font-medium md:ml-auto">
            Browse members by state
          </Link>
        </Panel>
      ) : (
        <MemberMatches name={r.name} congress={congress} q={q} />
      );
  }
}

function LinkRow({ href, lead, text, sub, aside }: { href: string | null; lead: ReactNode; text: ReactNode; sub?: ReactNode; aside?: ReactNode }) {
  return (
    <ResultRow href={href} cols={COLS} className="items-center py-3.5">
      <span className="num text-control text-muted">{lead}</span>
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="text-body font-medium">{text}</span>
        {sub && <span className="text-small text-muted">{sub}</span>}
      </span>
      <span>{aside}</span>
    </ResultRow>
  );
}

// A bill number in one Congress, looked up for its title, sponsor and stage.
function BillLookup({ r, congress }: { r: Extract<Reading, { kind: 'bill' }>; congress: number }) {
  const { q, bill, missing, law, status } = useBillLookup(r, congress);
  if (q.isLoading) return <LinkRow href={null} lead={ordinal(congress)} text={<span className="text-muted">Looking up {citation(r)}…</span>} />;
  if (!bill)
    return (
      <LinkRow
        href={missing ? null : hrefOf(r, congress)}
        lead={ordinal(congress)}
        text={<span className="text-muted">{missing ? `No ${citation(r)} in the ${ordinal(congress)} Congress` : `${citation(r)} in the ${ordinal(congress)} Congress`}</span>}
        sub={!missing && q.error ? <ErrorBox error={q.error} /> : undefined}
      />
    );
  return (
    <LinkRow
      href={hrefOf(r, congress)}
      lead={ordinal(congress)}
      text={bill.title || label(r.type, r.number)}
      sub={<BillMeta bill={bill} law={law} status={status} />}
    />
  );
}

// Under a found bill's title: the sponsor, what happened in words, a law's number and the
// date. Official wording stands on its own lines, so that only it is cut short.
function BillMeta({ bill, law, status }: { bill: NonNullable<ReturnType<typeof useBillLookup>['bill']>; law: string | undefined; status: ReturnType<typeof useBillLookup>['status'] }) {
  const s = bill.sponsors?.[0];
  const sponsor = s && `${sponsorName(s)} (${sponsorTag(s)})`;
  const after = [law, day(bill.latestAction?.actionDate)];
  if (status && !status.plain)
    return (
      <span className="flex flex-col wrap-anywhere">
        <span>{sponsor}</span>
        <span className="line-clamp-2 md:line-clamp-3">{status.text}</span>
        <span>{after.filter(Boolean).join(' · ')}</span>
      </span>
    );
  return <>{[sponsor, status?.text, ...after].filter(Boolean).join(' · ')}</>;
}

// ---------- members by name ----------

// The API has no name search: match the selected Congress's member list.
function MemberMatches({ name, congress, q }: { name: string; congress: number; q: string }) {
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
      {members.rows.map((m) => (
        <LinkRow key={m.key} href={m.href} lead={m.chamber} text={m.name} sub={m.sub} aside={<Party party={m.party}>{m.tag}</Party>} />
      ))}
      {members.total > 30 && (
        <p className="m-0 border-t border-line px-5 py-3 text-small text-muted">
          Showing 30 of {members.total}. <Link href="/members">Browse all members</Link>
        </p>
      )}
    </ResultCard>
  );
}

function NoMatch({ q, what = 'Nothing here matches' }: { q: string; what?: string }) {
  return (
    <Panel className="flex flex-wrap items-baseline gap-x-4 gap-y-2 text-control">
      <span className="font-semibold">
        {what} &ldquo;{q}&rdquo;.
      </span>
      <span className="text-muted">The API has no full-text search.</span>
      <a href={congressGovSearch(q)} target="_blank" rel="noopener" className="font-medium md:ml-auto">
        Search congress.gov for &ldquo;{q}&rdquo; ↗
      </a>
    </Panel>
  );
}
