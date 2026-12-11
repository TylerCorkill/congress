import { configGET } from '@/lib/server/routes';

// {demoKey}: what a native app asks at startup (lib/server/routes.ts). Read at request time.
export const dynamic = 'force-dynamic';

export function GET(req: Request) {
  return configGET(req);
}
