import { useLocalSearchParams } from 'expo-router';
import { parseMemberRoute } from '@congress/core/routeParams';
import { NotFound } from '~/RouteStub';
import { MemberScreen } from '~/screens/MemberScreen';

// /member/{id}?tab=sponsored|cosponsored&offset=&fp=
export default function MemberRoute() {
  const params = useLocalSearchParams();
  const p = parseMemberRoute(params, params);
  if (!p) return <NotFound />;
  const { key, ...props } = p;
  return <MemberScreen key={key} {...props} />;
}
