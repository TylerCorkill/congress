import { useLocalSearchParams } from 'expo-router';
import { parseCommitteePrintRoute } from '@congress/core/routeParams';
import { RouteStub } from '~/RouteStub';

export default function CommitteePrintRoute() {
  const params = useLocalSearchParams();
  return <RouteStub title="Committee print" parsed={parseCommitteePrintRoute(params)} issue="#30" />;
}
