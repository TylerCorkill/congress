import { useLocalSearchParams } from 'expo-router';
import { parseCommitteeReportRoute } from '@congress/core/routeParams';
import { RouteStub } from '~/RouteStub';

export default function CommitteeReportRoute() {
  const params = useLocalSearchParams();
  return <RouteStub title="Committee report" parsed={parseCommitteeReportRoute(params)} issue="#30" />;
}
