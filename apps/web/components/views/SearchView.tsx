'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useId, useMemo, useState, type ReactNode } from 'react';
import { congressApi, useGetBillQuery } from '@congress/api/generated';
import { Button, Party, SearchField } from '@congress/ui';
import { useAppDispatch, useDemoKey } from '@congress/core/store';
import { allPages, useAsync, useNow } from '@congress/core/fetching';
import { CURRENT_CONGRESS, day, displayName, label, ordinal, partyKey, stateCode } from '@congress/core/format';
import { memberHref, searchHref } from '@congress/core/routes';
import { citation, congressGovSearch, describe, directHref, hrefOf, parseQuery, type Reading } from '@congress/core/search';
import { BillStage, billStage, sponsorName, sponsorTag } from '../bills';
import { CapsHead, Eyebrow, Panel, ResultRow } from '../page';
import { useCongressParam } from '../shell/Masthead';
import { ErrorBox, Loading } from '../ui';

// /search?q=: the API has no full-text search, so the query is read as the records it could
// name (lib/search.ts). One record with its Congress opens directly; anything else lists
// what it could be.

const RECENT = 4;
const COLS = 'grid-cols-[120px_minmax(0,1fr)_auto]';

const EXAMPLES: { ex: string[]; what: string }[] = [
  { ex: ['H.R. 3684', 'hr3684', '117 hr 3684'], what: 'A bill or resolution, any type, with or without the Congress.' },
  { ex: ['S.Amdt. 2137'], what: 'An amendment.' },
  { ex: ['PN1272-5'], what: 'A nomination (the current Congress unless given).' },
  { ex: ['Treaty Doc. 117-1'], what: 'A treaty.' },
  { ex: ['Roll 369', 'Senate vote 314'], what: 'A roll call in the current Congress and session, or as given ("117 senate vote 314").' },
  { ex: ['Warren', 'Oregon'], what: 'Members by name (from the current Congress\'s member list) or by state.' },
  { ex: ['https://www.congress.gov/bill/117th-congress/house-bill/3684'], what: 'A congress.gov or api.congress.gov link opens here.' },
];

export function SearchView({ q }: { q: string }) {
  const router = useRouter();
  const congress = useCongressParam();
  const now = useNow();
  const readings = useMemo(() => parseQuery(q, { congress, current: CURRENT_CONGRESS, year: new Date(now).getFullYear() }), [q, congress, now]);
  const direct = directHref(readings);
  const [value, setValue] = useState(q);
  const labelId = useId();

  // One record with its Congress: go straight there (replace, so Back skips the search).
  useEffect(() => {
    if (direct) router.replace(direct);
  }, [direct, router]);

  return (
    <div className="flex flex-wrap items-start gap-8">
      <section className="flex min-w-0 flex-[999_1_600px] flex-col gap-6">
        <h1 className="sr-only">Search</h1>
        <form
          role="search"
          className="flex flex-col gap-2 rounded-card border border-line bg-surface px-5 py-5 md:px-6"
          onSubmit={(e) => {
            e.preventDefault();
            if (value.trim()) router.push(searchHref(value.trim(), congress));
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
          {q && readings.length > 0 && <ReadAs readings={readings} congress={congress} />}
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
        {EXAMPLES.map((f) => (
          <div key={f.what} className="flex flex-col gap-0.5 border-t border-line pt-2.5">
            <span className="flex flex-wrap gap-x-3 gap-y-1">
              {f.ex.map((ex) => (
                <Link key={ex} href={searchHref(ex, congress)} className="font-mono text-control font-semibold break-all">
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

function ReadAs({ readings, congress }: { readings: Reading[]; congress: number }) {
  const r = readings[0];
  const listed = (r.kind === 'bill' || r.kind === 'amendment') && !r.congress;
  return (
    <span className="text-control text-muted">
      Read as{' '}
      {readings.map((x, i) => (
        <span key={i}>
          {i > 0 && ' or '}
          <strong className="text-ink">{describe(x)}</strong>
        </span>
      ))}
      {listed && `, no Congress given, so the ${RECENT} most recent Congresses up to the ${ordinal(congress)} are listed`}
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

const recent = (congress: number) => Array.from({ length: RECENT }, (_, i) => congress - i).filter((c) => c >= 1);

function Result({ r, congress, q }: { r: Reading; congress: number; q: string }) {
  const demoKey = useDemoKey();
  switch (r.kind) {
    case 'bill':
      return (
        <ResultCard title={`Bills · ${citation(r)}`}>
          {(r.congress ? [r.congress] : recent(congress)).map((c) =>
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
          {(r.congress ? [r.congress] : recent(congress)).map((c) => (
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
  const q = useGetBillQuery({ congress, billType: r.type, billNumber: r.number });
  const bill = q.data?.bill;
  if (q.isLoading) return <LinkRow href={null} lead={ordinal(congress)} text={<span className="text-muted">Looking up {citation(r)}…</span>} />;
  if (!bill) {
    const missing = (q.error as { status?: number } | undefined)?.status === 404;
    return (
      <LinkRow
        href={missing ? null : hrefOf(r, congress)}
        lead={ordinal(congress)}
        text={<span className="text-muted">{missing ? `No ${citation(r)} in the ${ordinal(congress)} Congress` : `${citation(r)} in the ${ordinal(congress)} Congress`}</span>}
        sub={!missing && q.error ? <ErrorBox error={q.error} /> : undefined}
      />
    );
  }
  const sponsor = bill.sponsors?.[0];
  const law = bill.laws?.map((l) => `${l.type} ${l.number}`).join(', ');
  const meta = [
    sponsor && `${sponsorName(sponsor)} (${sponsorTag(sponsor)})`,
    law ? `Became ${law}` : bill.latestAction?.text,
    day(bill.latestAction?.actionDate),
  ]
    .filter(Boolean)
    .join(' · ');
  return <LinkRow href={hrefOf(r, congress)} lead={ordinal(congress)} text={bill.title || label(r.type, r.number)} sub={meta} aside={<BillStage stage={billStage(bill)} />} />;
}

// ---------- members by name ----------

const fold = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();

// The API has no name search: match the selected Congress's member list (a few pages,
// cached by the proxy for a day).
function MemberMatches({ name, congress, q }: { name: string; congress: number; q: string }) {
  const dispatch = useAppDispatch();
  const members = useAsync(
    (signal) =>
      allPages(
        (offset, limit) => dispatch(congressApi.endpoints.getMembersByCongressNumber.initiate({ congress, currentMember: false, offset, limit }, { subscribe: false })).unwrap(),
        (r) => r.members,
        { maxPages: 4, signal },
      ),
    [congress],
  );
  const words = fold(name).split(/[\s,.]+/).filter(Boolean);
  const matches = (members.data || []).filter((m) => {
    const n = fold(m.name || '');
    return words.every((w) => n.includes(w));
  });
  if (members.loading) return <Loading msg={`Searching members of the ${ordinal(congress)} Congress…`} />;
  if (members.error) return <ErrorBox error={members.error} />;
  if (!matches.length) return <NoMatch q={q} what={`No members of the ${ordinal(congress)} Congress match`} />;
  return (
    <ResultCard title={`Members · ${ordinal(congress)} Congress`}>
      {matches.slice(0, 30).map((m) => {
        const terms = m.terms?.item ?? [];
        const chamber = terms[terms.length - 1]?.chamber?.replace(/ of Representatives$/, '');
        const tag = [partyKey(m.partyName), stateCode(m.state) || m.state, m.district || null].filter(Boolean).join('-');
        return (
          <LinkRow
            key={m.bioguideId}
            href={memberHref(m.bioguideId)}
            lead={chamber}
            text={displayName(m.name)}
            sub={[m.partyName, m.state].filter(Boolean).join(' · ')}
            aside={<Party party={m.partyName}>{tag}</Party>}
          />
        );
      })}
      {matches.length > 30 && (
        <p className="m-0 border-t border-line px-5 py-3 text-small text-muted">
          Showing 30 of {matches.length}. <Link href="/members">Browse all members</Link>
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
