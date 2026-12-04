import { useLocalSearchParams } from 'expo-router';
import { parseFingerprintRoute } from '@congress/core/routeParams';
import { NotFound } from '~/RouteStub';
import { FingerprintScreen } from '~/screens/fingerprint/FingerprintScreen';

// /fingerprint/{congress}?party=&state=&chamber=&area=&offset=
export default function FingerprintRoute() {
  const params = useLocalSearchParams();
  const p = parseFingerprintRoute(params, params);
  if (!p) return <NotFound />;
  const { key, ...props } = p;
  return <FingerprintScreen key={key} {...props} />;
}
