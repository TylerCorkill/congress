import type { ReactNode } from 'react';

// Loading and ProgressBar props on every platform (ProgressBar.tsx /
// ProgressBar.native.tsx).
export type LoadingProps = { msg?: ReactNode };
export type ProgressBarProps = { label: ReactNode; value: number; max?: number; valueLabel?: string; className?: string };
