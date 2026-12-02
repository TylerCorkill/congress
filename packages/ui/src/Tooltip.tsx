'use client';

import type { ReactElement, ReactNode } from 'react';
import { OverlayArrow, Tooltip as RACTooltip, TooltipTrigger, type TooltipProps as RACTooltipProps } from 'react-aria-components';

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
      <RACTooltip
        placement={placement}
        offset={8}
        className="max-w-xs rounded-control bg-navy px-2.5 py-1.5 text-small text-on-navy shadow-pop outline-hidden"
      >
        <OverlayArrow>
          <svg width={8} height={8} viewBox="0 0 8 8" className="fill-navy group-data-[placement=bottom]:rotate-180">
            <path d="M0 0 L4 4 L8 0" />
          </svg>
        </OverlayArrow>
        {content}
      </RACTooltip>
    </TooltipTrigger>
  );
}
