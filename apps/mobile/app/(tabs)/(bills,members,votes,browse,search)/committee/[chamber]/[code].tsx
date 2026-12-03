import { useLocalSearchParams } from 'expo-router';
import { parseCommitteeRoute } from '@congress/core/routeParams';
import { RouteStub } from '~/RouteStub';

export default function CommitteeRoute() {
  const params = useLocalSearchParams();
  return <RouteStub title="Committee" parsed={parseCommitteeRoute(params, params)} issue="#30" />;
}
