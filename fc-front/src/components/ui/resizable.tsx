import * as React from 'react'
import * as ResizablePrimitive from '@ui-sdk/react/resizable'
import { cn } from 'cn'

function ResizablePanelGroup({
  className,
  ...props
}: React.ComponentProps<typeof ResizablePrimitive.Resizable>) {
  return (
    <ResizablePrimitive.Resizable
      className={cn('flex h-full w-full data-vertical:flex-col', className)}
      {...props}
    />
  )
}

function ResizablePanel({
  ...props
}: React.ComponentProps<typeof ResizablePrimitive.ResizablePanel>) {
  return <ResizablePrimitive.ResizablePanel {...props} />
}

function ResizableHandle({
  withHandle,
  className,
  ...props
}: React.ComponentProps<typeof ResizablePrimitive.ResizableHandle> & {
  withHandle?: boolean
}) {
  return (
    <ResizablePrimitive.ResizableHandle
      className={cn(
        'bg-border ring-offset-background focus-visible:ring-ring relative flex w-px items-center justify-center after:absolute after:inset-y-0 after:left-1/2 after:w-1 after:-translate-x-1/2 focus-visible:ring-1 focus-visible:outline-hidden aria-[orientation=horizontal]:h-px aria-[orientation=horizontal]:w-full aria-[orientation=horizontal]:after:left-0 aria-[orientation=horizontal]:after:h-1 aria-[orientation=horizontal]:after:w-full aria-[orientation=horizontal]:after:translate-x-0 aria-[orientation=horizontal]:after:-translate-y-1/2 [&[aria-orientation=horizontal]>div]:rotate-90',
        className,
      )}
      {...props}
    >
      {withHandle && (
        <div className="bg-border z-10 flex h-6 w-1 shrink-0 rounded-lg" />
      )}
    </ResizablePrimitive.ResizableHandle>
  )
}

export { ResizableHandle, ResizablePanel, ResizablePanelGroup }
