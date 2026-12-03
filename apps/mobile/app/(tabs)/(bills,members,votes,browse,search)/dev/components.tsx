import { Stack, useLocalSearchParams } from 'expo-router';
import { ComponentGallery } from '~/dev/ComponentGallery';
import { NotFound } from '~/RouteStub';

// /dev/components: the @congress/ui gallery, in development builds only (a release build
// shows Not found). Open it with congress://dev/components; ?only=Tabs,Select shows just
// those groups.
export default function ComponentsRoute() {
  const { only } = useLocalSearchParams<{ only?: string }>();
  if (!__DEV__) return <NotFound />;
  return (
    <>
      <Stack.Screen options={{ title: 'Components' }} />
      <ComponentGallery only={only ? only.split(',') : undefined} />
    </>
  );
}
