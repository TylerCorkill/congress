import { useLocalSearchParams } from 'expo-router';
import { parseCommitteePrintRoute } from '@congress/core/routeParams';
import { NotFound } from '~/RouteStub';
import { PrintScreen } from '~/screens/browse/CommitteeScreens';

export default function CommitteePrintRoute() {
  const params = useLocalSearchParams();
  const r = parseCommitteePrintRoute(params);
  if (!r) return <NotFound />;
  return <PrintScreen key={r.key} congress={r.congress} chamber={r.chamber} jacket={r.jacket} />;
}
