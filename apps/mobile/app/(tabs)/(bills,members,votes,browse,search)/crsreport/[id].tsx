import { useLocalSearchParams } from 'expo-router';
import { parseCrsReportRoute } from '@congress/core/routeParams';
import { RouteStub } from '~/RouteStub';

export default function CrsReportRoute() {
  const params = useLocalSearchParams();
  return <RouteStub title="CRS report" parsed={parseCrsReportRoute(params)} issue="#30" />;
}
