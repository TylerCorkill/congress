'use client';

import type { ReactElement, ReactNode } from 'react';
import { Tooltip as RACTooltip, TooltipTrigger, type TooltipProps as RACTooltipProps } from 'react-aria-components';

// A short hint on a control, shown on hover (after a delay) and on keyboard focus, hidden
// with Escape. The trigger must be a React Aria control (Button, ToggleButton, Link) so
// it can be focused and described. Charts keep their own tooltip (components/charts).
//
//   <Tooltip content="Mark as seen"><Button variant="quiet">✓ Seen</Button></Tooltip>
export function Tooltip({
  content,
  children,
  placement = 'top',
  delay = 500,
}: {
  content: ReactNode;
  children: ReactElement;
  placement?: RACTooltipProps['placement'];
  delay?: number;
}) {
  return (
    <TooltipTrigger delay={delay}>
      {children}
      <RACTooltip placement={placement} offset={8} className="max-w-xs border border-line-strong bg-masthead px-3 py-2 text-small text-on-masthead outline-hidden">
        {content}
      </RACTooltip>
    </TooltipTrigger>
  );
}
