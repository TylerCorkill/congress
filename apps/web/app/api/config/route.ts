import { isDemoKey } from '@/lib/server/congress';
import { handle } from '@/lib/server/http';

// Whether the server is on the shared DEMO_KEY (the layout also reads this directly).
export const GET = handle(async () => ({ demoKey: isDemoKey() }));
