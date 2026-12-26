import * as React from 'react'

import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from '@/components/ui/drawer'

export default function SidebarMobileDrawer({
  open,
  onOpenChange,
  side,
  widthMobile,
  children,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  side: 'left' | 'right'
  widthMobile: string
  children: React.ReactNode
}) {
  return (
    <Drawer open={open} onOpenChange={onOpenChange} swipeDirection={side}>
      <DrawerContent
        data-sidebar="sidebar"
        data-slot="sidebar"
        data-mobile="true"
        className="bg-sidebar text-sidebar-foreground p-0 shadow-lg data-[swipe-axis=x]:w-(--sidebar-width)"
        style={
          {
            '--sidebar-width': widthMobile,
          } as React.CSSProperties
        }
      >
        <DrawerHeader className="sr-only">
          <DrawerTitle>Sidebar</DrawerTitle>
          <DrawerDescription>Displays the mobile sidebar.</DrawerDescription>
        </DrawerHeader>
        <div className="flex h-full w-full flex-col">{children}</div>
      </DrawerContent>
    </Drawer>
  )
}
