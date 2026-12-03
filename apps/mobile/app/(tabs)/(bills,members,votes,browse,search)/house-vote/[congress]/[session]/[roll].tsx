import { useLocalSearchParams } from 'expo-router';
import { parseHouseVoteRoute } from '@congress/core/routeParams';
import { RouteStub } from '~/RouteStub';

export default function HouseVoteRoute() {
  const params = useLocalSearchParams();
  return <RouteStub title="House roll call" parsed={parseHouseVoteRoute(params)} issue="#29" />;
}
