import { useLocalSearchParams } from 'expo-router';
import { parseDailyRecordRoute } from '@congress/core/routeParams';
import { RouteStub } from '~/RouteStub';

export default function DailyRecordRoute() {
  const params = useLocalSearchParams();
  return <RouteStub title="Daily Congressional Record" parsed={parseDailyRecordRoute(params)} issue="#30" />;
}
