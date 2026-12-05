import type { FPBill, FPMember, FPPending, Fingerprint } from '@congress/core/fingerprint';

// Fingerprint aggregate (apps/web/app/api/fingerprint/{congress}) and its 202 "building" reply.

export const fpMember = (over: Partial<FPMember> = {}): FPMember => ({
  bioguideId: 'W000779',
  name: 'Wyden, Ron',
  party: 'D',
  state: 'OR',
  chamber: 'Senate',
  district: null,
  ...over,
});

export const fpBill = (over: Partial<FPBill> = {}): FPBill => ({
  member: 0,
  type: 's',
  number: '100',
  title: 'A tax bill',
  area: 0,
  stage: 'Introduced',
  introduced: '2025-01-15',
  ...over,
});

/**
 * Four members (a Senate Democrat, a Senate Republican, a House Republican, a House
 * independent), two policy areas and six bills across stages, one with no policy area yet.
 */
export const fingerprint = (over: Partial<Fingerprint> = {}): Fingerprint => ({
  congress: 119,
  members: [
    fpMember(),
    fpMember({ bioguideId: 'C001056', name: 'Cornyn, John', party: 'R', state: 'TX' }),
    fpMember({ bioguideId: 'A000375', name: 'Arrington, Jodey C.', party: 'R', state: 'TX', chamber: 'House', district: 19 }),
    fpMember({ bioguideId: 'I000001', name: 'Indie, Ida', party: 'I', state: 'VT', chamber: 'House', district: 0 }),
  ],
  areas: ['Taxation', 'Health'],
  bills: [
    fpBill(),
    fpBill({ number: '101', title: 'A health bill', area: 1, stage: 'Committee' }),
    fpBill({ member: 1, number: '102', stage: 'Passed Senate' }),
    fpBill({ member: 2, type: 'hr', number: '200', area: 1, stage: 'Passed House' }),
    fpBill({ member: 2, type: 'hres', number: '201', area: -1, stage: 'Introduced' }),
    fpBill({ member: 3, type: 'hr', number: '202', stage: 'Law' }),
  ],
  ...over,
});

/** A Congress with no members or bills. */
export const fingerprintEmpty = (over: Partial<Fingerprint> = {}): Fingerprint => fingerprint({ members: [], areas: [], bills: [], ...over });

/** The body of the 202 answer while the server builds. */
export const fingerprintPending = (over: Partial<FPPending> = {}): FPPending => ({ building: true, done: 10, total: 100, ...over });
