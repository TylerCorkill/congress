import { useLocalSearchParams } from 'expo-router';
import { parseSearchParams } from '@congress/core/routeParams';
import { RouteStub } from '~/RouteStub';

export default function SearchRoute() {
  const params = useLocalSearchParams();
  return <RouteStub title="Search" parsed={parseSearchParams(params)} issue="#29" />;
}
