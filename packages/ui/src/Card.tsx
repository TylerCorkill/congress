import { Spacer } from './layout';
import { cardClass } from './classes';
import { cx } from './cx';
import { hasBody, hasValue, type CardProps, type ErrorBoxProps, type FactProps, type FactsProps, type NoticeProps, type NoticeTone, type SectionProps } from './Card.types';

// Presentational: no React Aria, no hooks, so server components can use them. Props:
// Card.types.ts; native: Card.native.tsx.
export { cardClass };
export type { CardProps, ErrorBoxProps, FactProps, FactsProps, NoticeProps, NoticeTone, SectionProps };

// A surface panel. `padded` adds the standard inset; leave it off for cards that hold
// full-bleed rows or tabs.
export function Card({ as: Tag = 'div', padded = false, className, children, id }: CardProps) {
  return (
    <Tag id={id} className={cx(cardClass, padded && 'px-4.5 py-4', className)}>
      {children}
    </Tag>
  );
}

// A titled card section (h2 + optional aside). Renders nothing when it has no body.
export function Section({ title, aside, children, id }: SectionProps) {
  if (!hasBody(children)) return null;
  return (
    <Card as="section" padded id={id}>
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <h2>{title}</h2>
        <Spacer />
        {aside}
      </div>
      {children}
    </Card>
  );
}

// One "name value" pair in a Facts row; renders nothing without a value (0 counts).
export const Fact = ({ name, children }: FactProps) =>
  hasValue(children) ? (
    <span>
      {name} <b className="font-semibold text-ink">{children}</b>
    </span>
  ) : null;

export function Facts({ children, className }: FactsProps) {
  return <div className={cx('mt-3 flex flex-wrap gap-x-5.5 gap-y-1.5 text-body text-muted', className)}>{children}</div>;
}

// A status line in a box. warning: demo key, partial data; danger: failed actions; info: tips.
const noticeTones: Record<NoticeTone, string> = {
  info: 'bg-accent-soft text-accent',
  warning: 'bg-warning-soft text-warning',
  danger: 'bg-danger-soft text-danger',
  success: 'bg-success-soft text-success',
};
export function Notice({ tone = 'info', children, className }: NoticeProps) {
  return (
    <div role={tone === 'danger' ? 'alert' : 'status'} className={cx('rounded-control px-3.5 py-2.5 text-body', noticeTones[tone], className)}>
      {children}
    </div>
  );
}

// A failed load, in place of the content.
export function ErrorBox({ children }: ErrorBoxProps) {
  return (
    <div role="alert" className="px-4 py-10 text-center text-danger">
      <span aria-hidden="true">⚠ </span>
      {children}
    </div>
  );
}
