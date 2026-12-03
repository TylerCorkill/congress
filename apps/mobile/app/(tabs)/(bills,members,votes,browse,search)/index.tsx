import { useLocalSearchParams } from 'expo-router';
import { parseBillsParams } from '@congress/core/routeParams';
import { BillsScreen } from '~/screens/BillsScreen';

// / (the Bills tab): ?congress=&chamber=&type=&sort=&from=&to=&limit=&offset=, as on the web.
export default function BillsRoute() {
  const params = useLocalSearchParams();
  return <BillsScreen params={parseBillsParams(params)} />;
}
