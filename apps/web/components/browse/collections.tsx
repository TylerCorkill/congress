'use client';

import type { ComponentType } from 'react';
import type { VizProps } from './viz';
import { HouseVotesViz, MeetingsViz, NominationsViz, RecordViz } from './viz';

// The collections registry is @congress/core/browse/collections (list calls, sub-filters,
// rows, enrichment); the web adds each collection's charts here.

export { COLLECTIONS, houseCommRows, nominationRows, reportRows, senateCommRows, treatyHref, type Collection } from '@congress/core/browse/collections';

type Viz = ComponentType<VizProps<unknown, unknown>>;
const viz = <T, D>(c: ComponentType<VizProps<T, D>>) => c as unknown as Viz;

// Charts above a collection's list, by collection key.
export const COLLECTION_VIZ: Record<string, Viz> = {
  'house-votes': viz(HouseVotesViz),
  nominations: viz(NominationsViz),
  meetings: viz(MeetingsViz),
  'daily-record': viz(RecordViz),
};
