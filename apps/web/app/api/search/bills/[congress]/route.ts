import { after } from 'next/server';
import { titleSearchGET } from '@/lib/server/routes';

// Bill title search in one Congress: 200 with a page of matches, 202 while the Congress's bill
// list is being read (lib/server/titles.ts, routes.ts). The list is read on after() the 202.
export const maxDuration = 300;

export async function GET(req: Request, { params }: { params: Promise<{ congress: string }> }) {
  return titleSearchGET(req, (await params).congress, (build) => after(build));
}
