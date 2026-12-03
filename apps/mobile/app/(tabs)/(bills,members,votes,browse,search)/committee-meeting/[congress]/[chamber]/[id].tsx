import { useLocalSearchParams } from 'expo-router';
import { parseCommitteeMeetingRoute } from '@congress/core/routeParams';
import { NotFound } from '~/RouteStub';
import { MeetingScreen } from '~/screens/browse/CommitteeScreens';

export default function CommitteeMeetingRoute() {
  const params = useLocalSearchParams();
  const r = parseCommitteeMeetingRoute(params);
  if (!r) return <NotFound />;
  return <MeetingScreen key={r.key} congress={r.congress} chamber={r.chamber} id={r.id} />;
}
