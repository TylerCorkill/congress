import type { ReactNode } from 'react';

// Stack, Empty and Spacer props on every platform (layout.tsx / layout.native.tsx).
export type StackProps = { children: ReactNode; className?: string };
export type EmptyProps = { children: ReactNode; className?: string };
