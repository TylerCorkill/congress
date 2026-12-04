import { useLocalSearchParams } from 'expo-router';
import { parseBillRoute } from '@congress/core/routeParams';
import { NotFound } from '~/RouteStub';
import { BillScreen } from '~/screens/BillScreen';

// /bill/{congress}/{type}/{number}
export default function BillRoute() {
  const p = parseBillRoute(useLocalSearchParams());
  if (!p) return <NotFound />;
  const { key, ...props } = p;
  return <BillScreen key={key} {...props} />;
}
