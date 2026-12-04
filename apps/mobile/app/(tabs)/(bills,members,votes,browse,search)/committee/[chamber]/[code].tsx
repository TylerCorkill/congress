import { useLocalSearchParams } from 'expo-router';
import { parseCommitteeRoute } from '@congress/core/routeParams';
import { NotFound } from '~/RouteStub';
import { CommitteeScreen } from '~/screens/browse/CommitteeScreens';

export default function CommitteeRoute() {
  const params = useLocalSearchParams();
  const r = parseCommitteeRoute(params, params);
  if (!r) return <NotFound />;
  return <CommitteeScreen key={r.key} chamber={r.chamber} code={r.code} tab={r.tab} offset={r.offset} />;
}
