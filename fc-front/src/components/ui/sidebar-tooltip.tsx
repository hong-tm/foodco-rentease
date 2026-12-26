import * as React from 'react'
import {
  mergeProps,
  renderElement,
  type RenderProp,
} from '@ui-sdk/react/primitive'

import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip'

export default function SidebarTooltipButton({
  tooltip,
  disabled,
  render,
  buttonProps,
  className,
}: {
  tooltip: React.ComponentProps<typeof TooltipContent>
  disabled: boolean
  render?: RenderProp
  buttonProps: Record<string, unknown>
  className: string
}) {
  const [open, setOpen] = React.useState(false)

  if (disabled && open) {
    setOpen(false)
  }

  const comp = renderElement(
    'button',
    mergeProps(buttonProps, { className }),
    <TooltipTrigger render={render} />,
  )

  return (
    <Tooltip disabled={disabled} open={open} onOpenChange={setOpen}>
      {comp}
      <TooltipContent side="right" align="center" {...tooltip} />
    </Tooltip>
  )
}
