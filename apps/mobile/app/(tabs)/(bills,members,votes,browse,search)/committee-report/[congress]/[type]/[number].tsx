import { useLocalSearchParams } from 'expo-router';
import { parseCommitteeReportRoute } from '@congress/core/routeParams';
import { NotFound } from '~/RouteStub';
import { ReportScreen } from '~/screens/browse/CommitteeScreens';

export default function CommitteeReportRoute() {
  const params = useLocalSearchParams();
  const r = parseCommitteeReportRoute(params);
  if (!r) return <NotFound />;
  return <ReportScreen key={r.key} congress={r.congress} type={r.type} number={r.number} />;
}
