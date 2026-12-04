import { useLocalSearchParams } from 'expo-router';
import { parseDailyRecordRoute } from '@congress/core/routeParams';
import { NotFound } from '~/RouteStub';
import { DailyRecordScreen } from '~/screens/browse/RecordScreens';

export default function DailyRecordRoute() {
  const params = useLocalSearchParams();
  const r = parseDailyRecordRoute(params);
  if (!r) return <NotFound />;
  return <DailyRecordScreen key={r.key} volume={r.volume} issue={r.issue} />;
}
