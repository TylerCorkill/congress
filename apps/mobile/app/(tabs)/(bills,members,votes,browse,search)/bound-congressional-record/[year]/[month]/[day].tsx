import { useLocalSearchParams } from 'expo-router';
import { parseBoundRecordRoute } from '@congress/core/routeParams';
import { NotFound } from '~/RouteStub';
import { BoundRecordScreen } from '~/screens/browse/RecordScreens';

export default function BoundRecordRoute() {
  const params = useLocalSearchParams();
  const r = parseBoundRecordRoute(params);
  if (!r) return <NotFound />;
  return <BoundRecordScreen key={r.key} year={r.year} month={r.month} day={r.day} />;
}
