// Fixes for places where congress.json (the official spec) disagrees with what
// api.congress.gov actually returns. Reads openapi/congress.json and
// openapi/observed.json (written by openapi/sample.mjs) and writes
// openapi/congress.patched.json, which the RTK Query codegen reads.
// The official file stays untouched, so `npm run spec:update` stays a plain download.
//
// What it changes:
//  1. Drops the `format` and `api_key` params: the proxy always sends format=json
//     and the key, so the generated hooks shouldn't take them. Drops XML responses.
//  2. Adds the `sort` param the bill and law lists accept but the spec leaves out.
//  3. Replaces each 200 response with the real envelope ({ bill, request },
//     { bills, pagination, request }, ...) inferred from live samples. The record
//     inside keeps the spec's component name (Bill, BillDetail, ...); its fields are
//     the sampled ones (they win on conflicts) plus any spec-only fields, so a field
//     the samples didn't happen to include is still typed.

import { readFileSync, writeFileSync } from 'node:fs';

const dir = new URL('.', import.meta.url);
const spec = JSON.parse(readFileSync(new URL('congress.json', dir), 'utf8'));
const observed = JSON.parse(readFileSync(new URL('observed.json', dir), 'utf8'));
const schemas = spec.components.schemas;

// Paths the API errors on (HTTP 500 upstream), so they couldn't be sampled:
// borrow the shape of a sibling that returns the same collection.
const BORROW = {
  '/bound-congressional-record/{year}': '/bound-congressional-record',
  '/bound-congressional-record/{year}/{month}': '/bound-congressional-record',
};

const SORTABLE = new Set(['getBills', 'getBillsByCongress', 'getBillsByCongressAndBillType', 'getLawsByCongress', 'getLawsByCongressAndLawType']);
const SORT_PARAM = {
  name: 'sort',
  in: 'query',
  description: 'Sort by update date in Congress.gov: "updateDate asc" or "updateDate desc".',
  schema: { type: 'string', enum: ['updateDate asc', 'updateDate desc'] },
};

// Fields the API documents (github.com/LibraryOfCongress/api.congress.gov/tree/main/Documentation)
// that are too rare for the samples to have caught, by component name.
const KNOWN_FIELDS = {
  // Only present on a cosponsor who withdrew (BillEndpoint.md, "cosponsors").
  CoSponsor: { sponsorshipWithdrawnDate: { type: 'string', format: 'date' } },
  AmendmentCosponsors: { sponsorshipWithdrawnDate: { type: 'string', format: 'date' } },
};

const pascal = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const ENVELOPE_KEYS = new Set(['request', 'pagination']);

// Merge spec-declared fields into an observed schema. Observed shapes win; spec-only
// properties are added (all optional, as everything here is).
function withSpecFields(obs, declared) {
  const decl = declared?.$ref ? schemas[declared.$ref.split('/').pop()] : declared;
  if (!decl || obs.type !== 'object' || !decl.properties) return obs;
  const properties = { ...obs.properties };
  for (const [k, s] of Object.entries(decl.properties)) if (!(k in properties)) properties[k] = s;
  return { ...obs, properties };
}

// Union two object schemas (a component reused by several operations).
function union(a, b) {
  if (!a) return b;
  if (a.type !== 'object' || b.type !== 'object') return a;
  const properties = { ...a.properties };
  for (const [k, s] of Object.entries(b.properties || {})) if (!(k in properties)) properties[k] = s;
  return { ...a, properties };
}

// Partitioned nominations are numbered like "1272-5" (nomination/119/1272-5), so the
// path parameter is a string, not the integer the spec says.
const params = spec.components.parameters;
if (params.nominationNumber) params.nominationNumber.schema = { type: 'string' };

const named = new Map(); // component name -> merged record schema
let patchedOps = 0;

for (const [path, item] of Object.entries(spec.paths)) {
  for (const op of Object.values(item)) {
    if (!op || typeof op !== 'object' || !op.operationId) continue;

    op.parameters = (op.parameters || []).filter((p) => p.$ref !== '#/components/parameters/format' && p.name !== 'format' && p.name !== 'api_key');
    if (SORTABLE.has(op.operationId) && !op.parameters.some((p) => p.$ref === '#/components/parameters/sort' || p.name === 'sort')) {
      op.parameters.push(SORT_PARAM);
    }
    for (const res of Object.values(op.responses || {})) {
      if (res?.content?.['application/xml']) delete res.content['application/xml'];
    }

    const obs = observed[path] || observed[BORROW[path]];
    const json = op.responses?.['200']?.content?.['application/json'];
    if (!obs || !json) continue;

    const declared = json.schema;
    const declaredName = declared?.$ref?.split('/').pop();
    const envelope = structuredClone(obs.schema);
    const dataKeys = Object.keys(envelope.properties || {}).filter((k) => !ENVELOPE_KEYS.has(k));

    // Name the record inside the envelope after the spec's component for it.
    if (declaredName && dataKeys.length === 1) {
      const k = dataKeys[0];
      const slot = envelope.properties[k];
      const record = slot.type === 'array' ? slot.items : slot;
      if (record?.type === 'object') {
        named.set(declaredName, union(named.get(declaredName), withSpecFields(record, declared)));
        const ref = { $ref: `#/components/schemas/${declaredName}` };
        if (slot.type === 'array') slot.items = ref;
        else envelope.properties[k] = slot.nullable ? { allOf: [ref], nullable: true } : ref;
      }
    }

    const responseName = `${pascal(op.operationId)}Response`;
    schemas[responseName] = envelope;
    json.schema = { $ref: `#/components/schemas/${responseName}` };
    patchedOps++;
  }
}

for (const [name, schema] of named) schemas[name] = schema;
// An amendment can amend a bill, another amendment or a treaty (AmendmentEndpoint.md);
// the samples only caught amendedBill, so give the other two the same shape. House
// amendments also carry a description.
const amdt = schemas.AmendmentNumber;
if (amdt?.properties?.amendedBill) {
  amdt.properties.amendedAmendment ??= amdt.properties.amendedBill;
  amdt.properties.amendedTreaty ??= {
    type: 'object',
    properties: { congress: { type: 'integer' }, treatyNumber: { type: 'integer' }, number: { type: 'integer' }, url: { type: 'string' } },
  };
  amdt.properties.description ??= { type: 'string' };
}
for (const [name, fields] of Object.entries(KNOWN_FIELDS)) {
  const s = schemas[name];
  if (s?.type === 'object') s.properties = { ...fields, ...s.properties };
}

// Documented fields too rare for the samples, at a nested path inside a component.
// Each was checked against the endpoint docs (Documentation/*Endpoint.md).
const str = { type: 'string' };
const NESTED = [
  // NominationEndpoint.md: nomination detail
  ['Nomination', ['isPrivileged'], { type: 'boolean' }],
  ['Nomination', ['nominationType', 'isMilitary'], { type: 'boolean' }],
  ['Nomination', ['nominationType', 'isCivilian'], { type: 'boolean' }],
  // NominationEndpoint.md: nominees (people)
  ...['prefix', 'suffix', 'effectiveDate', 'predecessorName'].map((k) => ['NominationNominee', [k], str]),
  // NominationEndpoint.md: hearings
  ['NominationHearing', ['partNumber'], str],
  // AmendmentEndpoint.md: amendments to an amendment (House ones have a description)
  ['AmendmentAmendments', ['description'], str],
  // CommitteeReportEndpoint.md: executive reports' treaties
  ['CommitteeReportsNumber', ['associatedTreaties'], { type: 'array', items: { type: 'object', properties: { congress: { type: 'integer' }, number: { type: 'integer' }, part: str, url: str } } }],
  // CommitteeMeetingEndpoint.md: related treaties; field meetings' address
  ['CommitteeMeetingDetail', ['relatedItems', 'treaties'], { type: 'array', items: { type: 'object', properties: { congress: { type: 'integer' }, number: { type: 'integer' }, part: str, url: str } } }],
  ['CommitteeMeetingDetail', ['location', 'address'], str],
];
for (const [name, path, schema] of NESTED) {
  let s = schemas[name];
  if (!s) throw new Error(`patch.mjs: no component ${name}`);
  for (const [i, k] of path.entries()) {
    if (k === '[]') {
      s = s.items;
      continue;
    }
    s.type ??= 'object';
    s.properties ??= {};
    if (i === path.length - 1) s.properties[k] ??= schema;
    else s = s.properties[k] ??= { type: 'object', properties: {} };
  }
}

writeFileSync(new URL('congress.patched.json', dir), JSON.stringify(spec, null, 2) + '\n');
console.log(`Wrote openapi/congress.patched.json (${patchedOps} responses replaced with sampled envelopes).`);
