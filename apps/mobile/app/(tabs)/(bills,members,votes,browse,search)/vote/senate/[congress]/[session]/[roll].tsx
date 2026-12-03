import { useLocalSearchParams } from 'expo-router';
import { parseSenateVoteRoute } from '@congress/core/routeParams';
import { RouteStub } from '~/RouteStub';

export default function SenateVoteRoute() {
  const params = useLocalSearchParams();
  return <RouteStub title="Senate roll call" parsed={parseSenateVoteRoute(params)} issue="#29" />;
}
