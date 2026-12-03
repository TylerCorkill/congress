import { useLocalSearchParams } from 'expo-router';
import { parseMembersParams } from '@congress/core/routeParams';
import { RouteStub } from '~/RouteStub';

export default function MembersRoute() {
  const params = useLocalSearchParams();
  return <RouteStub title="Members" parsed={parseMembersParams(params)} issue="#29" />;
}
