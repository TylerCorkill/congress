import { expect, test } from '@jest/globals';
import { meetingLine } from './viz';

test('meetingLine', () => {
  expect(meetingLine({ date: '2025-03-04T15:00:00Z', title: 'Markup', chamber: 'House', committees: 'Ways and Means', status: 'Cancelled', href: '/m/1' })).toEqual({
    when: 'Mar 4, 2025, 10:00 AM ET', title: 'Markup', sub: 'House · Ways and Means', status: 'Cancelled', href: '/m/1',
  });
});

test('meetingLine defaults: untitled, Scheduled and missing statuses are not shown', () => {
  expect(meetingLine({ date: '', chamber: 'Senate', committees: '', status: 'Scheduled', href: '/m/2' })).toEqual({ when: '', title: 'Untitled meeting', sub: 'Senate', status: null, href: '/m/2' });
  expect(meetingLine({ date: '', chamber: '', committees: '', href: '/m/3' }).status).toBeNull();
});
