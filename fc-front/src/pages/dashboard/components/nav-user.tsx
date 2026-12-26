import { Suspense, lazy, useState } from 'react'
import { ChevronsUpDownIcon } from 'lucide-react'

import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from '@/components/ui/sidebar'

const NavUserMenu = lazy(() => import('./NavUserMenu'))

function getFallback(name: string) {
  if (!name) return '??'
  return name
    .split(' ')
    .map((word) => word[0]?.toUpperCase() || '')
    .join('')
    .slice(0, 2)
}

export function NavUser({
  user,
}: {
  user: {
    name: string
    email: string
    avatar?: string
  }
}) {
  const [activated, setActivated] = useState(false)

  const trigger = (
    <SidebarMenuButton
      size="lg"
      aria-haspopup="menu"
      aria-expanded={false}
      onClick={() => setActivated(true)}
    >
      <Avatar className="h-8 w-8 rounded-full">
        <AvatarImage rel="preload" src={user.avatar} alt={user.name} />
        <AvatarFallback className="rounded-full">
          {getFallback(user.name)}
        </AvatarFallback>
      </Avatar>
      <div className="grid flex-1 text-left text-sm leading-tight">
        <span className="truncate font-semibold">{user.name}</span>
        <span className="type-caption truncate">{user.email}</span>
      </div>
      <ChevronsUpDownIcon className="ml-auto size-4" />
    </SidebarMenuButton>
  )

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        {activated ? (
          <Suspense fallback={trigger}>
            <NavUserMenu user={user} defaultOpen />
          </Suspense>
        ) : (
          trigger
        )}
      </SidebarMenuItem>
    </SidebarMenu>
  )
}
