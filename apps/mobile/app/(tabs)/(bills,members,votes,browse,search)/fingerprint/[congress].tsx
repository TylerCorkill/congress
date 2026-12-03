import { useLocalSearchParams } from 'expo-router';
import { parseFingerprintRoute } from '@congress/core/routeParams';
import { RouteStub } from '~/RouteStub';

export default function FingerprintRoute() {
  const params = useLocalSearchParams();
  return <RouteStub title="Legislative fingerprint" parsed={parseFingerprintRoute(params, params)} issue="#29" />;
}
