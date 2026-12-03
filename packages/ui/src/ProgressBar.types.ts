import type { ReactNode } from 'react';

// Spinner, Loading and ProgressBar props on every platform (ProgressBar.tsx /
// ProgressBar.native.tsx).
export type SpinnerProps = { label?: string; className?: string };
export type LoadingProps = { msg?: ReactNode };
export type ProgressBarProps = { label: ReactNode; value: number; max?: number; valueLabel?: string; className?: string };
