import { useLocalSearchParams } from 'expo-router';
import { parseCommitteeMeetingRoute } from '@congress/core/routeParams';
import { RouteStub } from '~/RouteStub';

export default function CommitteeMeetingRoute() {
  const params = useLocalSearchParams();
  return <RouteStub title="Committee meeting" parsed={parseCommitteeMeetingRoute(params)} issue="#30" />;
}
