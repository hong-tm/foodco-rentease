import { useSession } from '@/api/adminApi'
import { useNavigate } from '@tanstack/react-router'
import { MoonIcon } from 'lucide-react'

import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command'
import { useTheme } from '@/components/theme-provider'

import { navByRole, type AppPath, type Role } from './nav-data'

export default function CommandMenuDialog({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const navigate = useNavigate()
  const { data: session } = useSession()
  const { theme, setTheme } = useTheme()

  const nav =
    navByRole[(session?.user?.role as Role) ?? 'user'] ?? navByRole.user
  const go = (url: AppPath) => {
    onOpenChange(false)
    navigate({ to: url })
  }

  return (
    <CommandDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Quick access"
      description="Jump to any page"
    >
      <CommandInput placeholder="Jump to a page..." />
      <CommandList>
        <CommandEmpty>No matching page.</CommandEmpty>
        <CommandGroup heading="Quick access">
          {nav.quick.map((item) => (
            <CommandItem
              key={`quick-${item.title}`}
              value={`quick ${item.title}`}
              onSelect={() => go(item.url)}
            >
              <item.icon />
              {item.title}
            </CommandItem>
          ))}
        </CommandGroup>
        {nav.main.map((section) => (
          <CommandGroup key={section.title} heading={section.title}>
            {section.items.map((item) => (
              <CommandItem
                key={item.url}
                value={`${section.title} ${item.title}`}
                onSelect={() => go(item.url)}
              >
                <item.icon />
                {item.title}
              </CommandItem>
            ))}
          </CommandGroup>
        ))}
        {nav.secondary.length > 0 && (
          <CommandGroup heading="More">
            {nav.secondary.map((item) => (
              <CommandItem
                key={item.url}
                value={`more ${item.title}`}
                onSelect={() => go(item.url)}
              >
                <item.icon />
                {item.title}
              </CommandItem>
            ))}
          </CommandGroup>
        )}
        <CommandGroup heading="Appearance">
          <CommandItem
            value="toggle theme dark light"
            onSelect={() => {
              setTheme(theme === 'light' ? 'dark' : 'light')
              onOpenChange(false)
            }}
          >
            <MoonIcon />
            Toggle light and dark
          </CommandItem>
        </CommandGroup>
      </CommandList>
    </CommandDialog>
  )
}
