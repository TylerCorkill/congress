import { useLocalSearchParams } from 'expo-router';
import { parseVotesParams } from '@congress/core/routeParams';
import { RouteStub } from '~/RouteStub';

export default function VotesRoute() {
  const params = useLocalSearchParams();
  return <RouteStub title="Votes" parsed={parseVotesParams(params)} issue="#29" />;
}
