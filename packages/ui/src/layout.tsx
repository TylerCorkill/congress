import type { ReactNode } from 'react';

// Layout primitives with no app dependencies. Styled with Tailwind utilities and the
// theme colors from tokens.css (text-muted, ...); the app's globals.css @source-s this folder.

export const Spacer = () => <span className="flex-1" />;

export const Stack = ({ children, className = '' }: { children: ReactNode; className?: string }) => (
  <div className={`flex flex-col gap-4 ${className}`}>{children}</div>
);

export function Empty({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`px-4 py-10 text-center text-muted ${className}`}>{children}</div>;
}
