import { useLocalSearchParams } from 'expo-router';
import { parseCommunicationRoute } from '@congress/core/routeParams';
import { NotFound } from '~/RouteStub';
import { CommunicationScreen } from '~/screens/browse/RecordScreens';

export default function HouseCommunicationRoute() {
  const params = useLocalSearchParams();
  const r = parseCommunicationRoute('house-communication', params);
  if (!r) return <NotFound />;
  return <CommunicationScreen key={r.key} prefix={r.prefix} congress={r.congress} type={r.type} number={r.number} />;
}
