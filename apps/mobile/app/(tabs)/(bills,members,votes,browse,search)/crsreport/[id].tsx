import { useLocalSearchParams } from 'expo-router';
import { parseCrsReportRoute } from '@congress/core/routeParams';
import { NotFound } from '~/RouteStub';
import { CrsScreen } from '~/screens/browse/RecordScreens';

export default function CrsReportRoute() {
  const params = useLocalSearchParams();
  const r = parseCrsReportRoute(params);
  if (!r) return <NotFound />;
  return <CrsScreen key={r.key} id={r.id} />;
}
