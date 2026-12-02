// Small stroke icons for controls. Decorative: the control carries the name.
const base = 'size-4 shrink-0 fill-none stroke-current stroke-2 [stroke-linecap:round] [stroke-linejoin:round]';

export const ChevronDown = ({ className = '' }: { className?: string }) => (
  <svg viewBox="0 0 16 16" aria-hidden="true" className={`${base} ${className}`}>
    <path d="M4 6l4 4 4-4" />
  </svg>
);

export const Check = ({ className = '' }: { className?: string }) => (
  <svg viewBox="0 0 16 16" aria-hidden="true" className={`${base} ${className}`}>
    <path d="M3.5 8.5l3 3 6-7" />
  </svg>
);

export const Close = ({ className = '' }: { className?: string }) => (
  <svg viewBox="0 0 16 16" aria-hidden="true" className={`${base} ${className}`}>
    <path d="M4 4l8 8M12 4l-8 8" />
  </svg>
);
