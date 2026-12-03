import { useLocalSearchParams } from 'expo-router';
import { parseAmendmentRoute } from '@congress/core/routeParams';
import { NotFound } from '~/RouteStub';
import { AmendmentScreen } from '~/screens/browse/AmendmentScreen';

export default function AmendmentRoute() {
  const params = useLocalSearchParams();
  const r = parseAmendmentRoute(params);
  if (!r) return <NotFound />;
  return <AmendmentScreen key={r.key} congress={r.congress} type={r.type} number={r.number} />;
}
