import { useLocalSearchParams } from 'expo-router';
import { parseMemberRoute } from '@congress/core/routeParams';
import { RouteStub } from '~/RouteStub';

export default function MemberRoute() {
  const params = useLocalSearchParams();
  return <RouteStub title="Member" parsed={parseMemberRoute(params, params)} issue="#29" />;
}
