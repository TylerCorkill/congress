import type { Metadata } from 'next';
import { Public_Sans, Source_Serif_4 } from 'next/font/google';
import { connection } from 'next/server';
import './globals.css';
import { Providers } from './providers';
import { Nav } from '@/components/Nav';
import { LegacyHashRedirect } from '@/components/LegacyHashRedirect';
import { TooltipLayer } from '@/components/charts/tooltip';

// Design system fonts (self-hosted by next/font). tokens.css builds --font-sans and
// --font-serif on these variables.
const sans = Public_Sans({ subsets: ['latin'], variable: '--font-public-sans' });
const serif = Source_Serif_4({ subsets: ['latin'], axes: ['opsz'], variable: '--font-source-serif' });

// The Go API routes (internal/server) read the same variable.
const isDemoKey = () => !process.env.CONGRESS_API_KEY;

export const metadata: Metadata = {
  title: 'Congress Tracker',
  description: 'Track bills, their status, and which members of Congress support them.',
  icons: {
    icon: "data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'><rect width='32' height='32' rx='7' fill='%23142d55'/><path d='M6 25h20M8 22h16M9 13v9M13 13v9M19 13v9M23 13v9M7 13h18L16 6z' stroke='%23cda655' stroke-width='2' fill='none' stroke-linejoin='round'/></svg>",
  },
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // Read the key at request time, not build time.
  await connection();
  const demoKey = isDemoKey();
  return (
    <html lang="en" className={`${sans.variable} ${serif.variable}`}>
      <body>
        <Providers config={{ demoKey }}>
          <LegacyHashRedirect />
          <Nav />
          {demoKey && (
            <div className="mx-auto mt-4 w-[calc(100%-32px)] max-w-[1100px] rounded-control bg-warning-soft px-3.5 py-2.5 text-body text-warning">
              Using the shared <code>DEMO_KEY</code>, limited to about 10 requests per hour. Get a free key at{' '}
              <a href="https://api.congress.gov/sign-up/" target="_blank" rel="noopener">
                api.congress.gov/sign-up
              </a>{' '}
              and add <code>CONGRESS_API_KEY=…</code> to <code>.env</code>.
            </div>
          )}
          <main className="mx-auto w-full max-w-[1100px] flex-1 px-4 pt-6 pb-12" aria-live="polite">
            {children}
          </main>
          <footer className="px-4 pt-5 pb-7 text-center text-small text-muted">
            Data from{' '}
            <a href="https://api.congress.gov" target="_blank" rel="noopener">
              api.congress.gov
            </a>{' '}
            and{' '}
            <a href="https://www.senate.gov/legislative/votes_new.htm" target="_blank" rel="noopener">
              Senate.gov
            </a>
            . Status is inferred from bill actions.
          </footer>
          <TooltipLayer />
        </Providers>
      </body>
    </html>
  );
}
