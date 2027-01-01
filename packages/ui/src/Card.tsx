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

// A message in an outlined box. No status colour: a bold title and the strong outline set it
// apart. An urgent one is an alert, any other a status.
export function Notice({ tone, urgent = tone === 'danger', title, action, children, className }: NoticeProps) {
  return (
    <div role={urgent ? 'alert' : 'status'} className={cx('flex flex-col items-start gap-2 border border-line-strong bg-surface px-5 py-4 text-body wrap-anywhere text-ink', className)}>
      {title ? <div className="font-bold">{title}</div> : null}
      {hasBody(children) ? <div className="max-w-[38em]">{children}</div> : null}
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  );
}

// A failed load, in place of the content: an urgent Notice.
export function ErrorBox({ title, action, children }: ErrorBoxProps) {
  return (
    <Notice urgent title={title} action={action} className="m-4">
      {children}
    </Notice>
  );
}
