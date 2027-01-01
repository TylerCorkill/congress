import { cx } from './cx';
import { hasBody, type ErrorBoxProps, type NoticeProps, type NoticeTone } from './Notice.types';

// Presentational: no React Aria, no hooks, so server components can use them. Props:
// Notice.types.ts; native: Notice.native.tsx.
export type { ErrorBoxProps, NoticeProps, NoticeTone };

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
