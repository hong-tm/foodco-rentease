import { lazy, Suspense, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import {
  BadgeCheckIcon,
  ChevronsUpDownIcon,
  Loader2Icon,
  LogOutIcon,
  RectangleEllipsisIcon,
} from 'lucide-react'

import { authClient } from '@/lib/auth-client'

import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from '@/components/ui/sidebar'

const ResponsiveAlertDialog = lazy(() =>
  import('./ResponsiveAlertDialog').then((m) => ({
    default: m.ResponsiveAlertDialog,
  })),
)

export function NavUser({
  user,
}: {
  user: {
    name: string
    email: string
    avatar?: string
  }
}) {
  const { isMobile } = useSidebar()

  const navigate = useNavigate()
  const queryClient = useQueryClient()

  const [pending, setPending] = useState(false)
  const [dialogOpen, setDialogOpen] = useState(false)

  async function handlerSignOut() {
    try {
      setPending(true)
      await authClient.signOut({
        fetchOptions: {
          onSuccess: () => {
            navigate({ to: '/', replace: true })
            queryClient.clear()
          },
        },
      })
    } catch (err) {
      console.error('Sign-out failed:', err)
    } finally {
      setPending(false)
    }
  }

  const getFallback = (name: string) => {
    if (!name) return '??'
    const initials = name
      .split(' ') // Split the name into words
      .map((word) => word[0]?.toUpperCase() || '') // Get the first letter of each word
      .join('') // Combine them
    return initials.slice(0, 2) // Take the first two letters
  }

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        {dialogOpen ? (
          <Suspense fallback={null}>
            <ResponsiveAlertDialog
              title="Sign out?"
              description="This clears your session on this device."
              confirmLabel="Sign out"
              onClick={handlerSignOut}
              open={dialogOpen}
              setOpen={setDialogOpen}
            />
          </Suspense>
        ) : null}
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <SidebarMenuButton
                size="lg"
                className="data-open:bg-sidebar-accent data-open:text-sidebar-accent-foreground"
              />
            }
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
          </DropdownMenuTrigger>

          <DropdownMenuContent
            className="w-(--anchor-width) min-w-56 rounded-lg"
            side={isMobile ? 'bottom' : 'right'}
            align="end"
            sideOffset={4}
          >
            <DropdownMenuGroup>
              <DropdownMenuLabel className="p-0 font-normal">
                <div className="flex items-center gap-2 px-1 py-1.5 text-left text-sm">
                  <Avatar className="h-8 w-8 rounded-full">
                    <AvatarImage
                      rel="preload"
                      src={user.avatar}
                      alt={user.name}
                    />
                    <AvatarFallback className="rounded-full">
                      {getFallback(user.name)}
                    </AvatarFallback>
                  </Avatar>
                  <div className="grid flex-1 text-left text-sm leading-tight">
                    <span className="truncate font-semibold">{user.name}</span>
                    <span className="type-caption truncate">{user.email}</span>
                  </div>
                </div>
              </DropdownMenuLabel>
            </DropdownMenuGroup>

            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              <DropdownMenuItem
                onClick={() => navigate({ to: '/dashboard/change-password' })}
              >
                <RectangleEllipsisIcon />
                Change Password
              </DropdownMenuItem>
            </DropdownMenuGroup>

            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              <DropdownMenuItem
                onClick={() => navigate({ to: '/dashboard/account' })}
              >
                <BadgeCheckIcon />
                Account
              </DropdownMenuItem>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />

            <DropdownMenuItem onClick={() => setDialogOpen(true)}>
              <LogOutIcon />
              {pending ? (
                <>
                  <span>Log Out</span>
                  <Loader2Icon className="mr-2 h-4 w-4 animate-spin" />
                </>
              ) : (
                'Log Out'
              )}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    </SidebarMenu>
  )
}
