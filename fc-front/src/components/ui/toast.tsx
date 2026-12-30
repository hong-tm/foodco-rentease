import * as React from 'react'
import * as ToastPrimitive from '@ui-sdk/react/toast'
import { cn } from 'cn'
import {
  CircleCheckIcon,
  InfoIcon,
  Loader2Icon,
  OctagonXIcon,
  TriangleAlertIcon,
  XIcon,
} from 'lucide-react'

import { Button } from '@/components/ui/button'

const toast = ToastPrimitive.toast
const createToaster = ToastPrimitive.createToaster

function ToastRegion({
  className,
  ...props
}: React.ComponentProps<typeof ToastPrimitive.ToastRegion>) {
  return (
    <ToastPrimitive.ToastRegion
      className={cn(
        'pointer-events-none fixed inset-x-4 top-auto bottom-4 z-50 m-0 mx-auto w-auto max-w-sm overflow-visible border-0 bg-transparent p-0 outline-none sm:right-4 sm:left-auto sm:mx-0 sm:w-full',
        className,
      )}
      {...props}
    />
  )
}

function Toast({
  className,
  ...props
}: React.ComponentProps<typeof ToastPrimitive.Toast>) {
  return (
    <ToastPrimitive.Toast
      className={cn(
        'group/toast bg-popover text-popover-foreground focus-visible:border-ring focus-visible:ring-ring/50 pointer-events-auto absolute right-0 bottom-0 z-[calc(1000-var(--toast-index))] w-full origin-bottom rounded-lg border shadow-lg outline-none select-none focus-visible:ring-[3px]',
        '[--gap:0.75rem] [--height:var(--toast-front-height,var(--toast-height))] [--offset-y:calc(var(--toast-offset,0px)*-1+calc(var(--toast-index)*var(--gap)*-1)+var(--toast-swipe-y,0px))] [--peek:0.75rem] [--scale:calc(max(0,1-(var(--toast-index)*0.1)))] [--shrink:calc(1-var(--scale))]',
        'h-(--height) [transform:translateX(var(--toast-swipe-x,0px))_translateY(calc(var(--toast-swipe-y,0px)-(var(--toast-index)*var(--peek))-(var(--shrink)*var(--height))))_scale(var(--scale))] [transition:transform_400ms_ease,opacity_400ms_ease] data-swiping:transition-none motion-reduce:transition-opacity motion-reduce:duration-200 motion-reduce:data-ending-style:opacity-0 motion-reduce:data-starting-style:opacity-0',
        "after:absolute after:top-full after:left-0 after:h-[calc(var(--gap)+1px)] after:w-full after:content-['']",
        'data-expanded:h-(--toast-height) data-expanded:[transform:translateX(var(--toast-swipe-x,0px))_translateY(var(--offset-y))]',
        'data-[type=success]:bg-positive-soft data-[type=success]:text-positive-ink data-[type=warning]:bg-warning-soft data-[type=warning]:text-warning-ink data-[type=error]:bg-negative-soft data-[type=error]:text-negative-ink data-[type=info]:bg-brand-soft data-[type=info]:text-brand-ink',
        'motion-safe:data-starting-style:[transform:translateY(150%)]',
        'motion-safe:[&[data-ending-style]:not([data-swipe-direction])]:[transform:translateY(150%)]',
        'motion-safe:data-ending-style:data-[swipe-direction=down]:[transform:translateY(calc(var(--toast-swipe-y,0px)+150%))]',
        'motion-safe:data-ending-style:data-[swipe-direction=left]:[transform:translateX(calc(var(--toast-swipe-x,0px)-150%))_translateY(var(--offset-y))]',
        'motion-safe:data-ending-style:data-[swipe-direction=right]:[transform:translateX(calc(var(--toast-swipe-x,0px)+150%))_translateY(var(--offset-y))]',
        'motion-safe:data-ending-style:data-[swipe-direction=up]:[transform:translateY(calc(var(--toast-swipe-y,0px)-150%))]',
        'motion-safe:data-expanded:data-ending-style:data-[swipe-direction=down]:[transform:translateY(calc(var(--toast-swipe-y,0px)+150%))]',
        'motion-safe:data-expanded:data-ending-style:data-[swipe-direction=left]:[transform:translateX(calc(var(--toast-swipe-x,0px)-150%))_translateY(var(--offset-y))]',
        'motion-safe:data-expanded:data-ending-style:data-[swipe-direction=right]:[transform:translateX(calc(var(--toast-swipe-x,0px)+150%))_translateY(var(--offset-y))]',
        'motion-safe:data-expanded:data-ending-style:data-[swipe-direction=up]:[transform:translateY(calc(var(--toast-swipe-y,0px)-150%))]',
        className,
      )}
      {...props}
    />
  )
}

function ToastContent({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="toast-content"
      className={cn(
        'flex h-full items-center gap-3 overflow-hidden p-4 transition-opacity duration-250 ease-[cubic-bezier(0.22,1,0.36,1)] group-not-data-front/toast:opacity-0 group-data-expanded/toast:opacity-100',
        className,
      )}
      {...props}
    />
  )
}

function ToastTitle({
  className,
  ...props
}: React.ComponentProps<typeof ToastPrimitive.ToastTitle>) {
  return (
    <ToastPrimitive.ToastTitle
      className={cn('text-sm font-medium', className)}
      {...props}
    />
  )
}

function ToastDescription({
  className,
  ...props
}: React.ComponentProps<typeof ToastPrimitive.ToastDescription>) {
  return (
    <ToastPrimitive.ToastDescription
      className={cn('text-muted-foreground text-sm', className)}
      {...props}
    />
  )
}

function ToastAction({
  className,
  render = <Button variant="outline" size="sm" />,
  ...props
}: React.ComponentProps<typeof ToastPrimitive.ToastAction>) {
  return (
    <ToastPrimitive.ToastAction
      render={render}
      className={cn('shrink-0', className)}
      {...props}
    />
  )
}

function ToastClose({
  className,
  children,
  render = <Button variant="ghost" size="icon" className="size-8" />,
  ...props
}: React.ComponentProps<typeof ToastPrimitive.ToastClose>) {
  return (
    <ToastPrimitive.ToastClose
      aria-label="Close toast"
      render={render}
      className={cn(
        "text-muted-foreground hover:text-foreground relative shrink-0 after:absolute after:-inset-2 after:content-['']",
        className,
      )}
      {...props}
    >
      {children ?? <XIcon aria-hidden="true" />}
    </ToastPrimitive.ToastClose>
  )
}

function ToastIcon({ type }: { type: string | undefined }) {
  let icon: React.ReactNode = null

  if (type === 'success') {
    icon = <CircleCheckIcon aria-hidden="true" />
  }

  if (type === 'info') {
    icon = <InfoIcon aria-hidden="true" />
  }

  if (type === 'warning') {
    icon = <TriangleAlertIcon aria-hidden="true" />
  }

  if (type === 'error') {
    icon = <OctagonXIcon aria-hidden="true" />
  }

  if (type === 'loading') {
    icon = <Loader2Icon className="animate-spin" aria-hidden="true" />
  }

  if (!icon) {
    return null
  }

  return (
    <span
      data-slot="toast-icon"
      className="shrink-0 [&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-4"
    >
      {icon}
    </span>
  )
}

function Toaster({
  children,
  ...props
}: Omit<React.ComponentProps<typeof ToastPrimitive.ToastRegion>, 'children'> & {
  children?: React.ReactNode
}) {
  return (
    <>
      {children}
      <ToastRegion {...props}>
        {(toastItem) => (
          <Toast>
            {React.isValidElement(toastItem.data) ? (
              toastItem.data
            ) : (
              <ToastContent>
                <ToastIcon type={toastItem.type} />
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <ToastTitle />
                  <ToastDescription />
                </div>
                <ToastAction />
                <ToastClose />
              </ToastContent>
            )}
          </Toast>
        )}
      </ToastRegion>
    </>
  )
}

export {
  Toaster,
  Toast,
  ToastAction,
  ToastClose,
  ToastContent,
  ToastDescription,
  ToastRegion,
  ToastTitle,
  createToaster,
  toast,
}
