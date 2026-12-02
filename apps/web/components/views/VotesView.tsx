'use client';

import { PageHeader } from '../page';

// Placeholder: Agent B builds this from the Votes mock.
export function VotesView(props: { chamber: '' | 'house' | 'senate'; congress: number; session: number; result: string; sort: string }) {
  return <PageHeader eyebrow={`${props.congress}th Congress`} title="Roll-call votes" />;
}
