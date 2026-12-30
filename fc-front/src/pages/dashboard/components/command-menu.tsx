import { Suspense, lazy, useEffect, useState } from 'react'
import { SearchIcon } from 'lucide-react'

import { Button } from '@/components/ui/button'

const CommandMenuDialog = lazy(() => import('./command-menu-dialog'))

export function CommandMenu() {
  const [open, setOpen] = useState(false)

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() === 'k' && (event.metaKey || event.ctrlKey)) {
        event.preventDefault()
        setOpen((value) => !value)
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])

  return (
    <>
      <Button
        variant="outline"
        onClick={() => setOpen(true)}
        aria-label="Open quick access"
        className="text-muted-foreground size-11 p-0 font-normal md:size-9 md:w-56 md:justify-start md:px-3"
      >
        <SearchIcon />
        <span className="type-meta hidden md:inline">Quick access</span>
        <kbd className="type-meta bg-muted ml-auto hidden rounded-sm px-1.5 py-0.5 md:inline">
          Ctrl K
        </kbd>
      </Button>
      {open ? (
        <Suspense fallback={null}>
          <CommandMenuDialog open={open} onOpenChange={setOpen} />
        </Suspense>
      ) : null}
    </>
  )
}
