import { MoonIcon, SunIcon } from 'lucide-react'

import { Button } from '@/components/ui/button'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip'
import { useTheme } from '@/components/theme-provider'

export function ModeToggle() {
  const { setTheme } = useTheme()

  const toggleTheme = () => {
    setTheme(
      document.documentElement.classList.contains('dark') ? 'light' : 'dark',
    )
  }

  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            variant="ghost"
            size="icon"
            className="max-md:size-11"
            onClick={toggleTheme}
          />
        }
      >
        <SunIcon className="ease-popup size-5 transition-[opacity,scale] duration-200 dark:opacity-0 motion-safe:dark:scale-95" />
        <MoonIcon className="ease-popup absolute size-5 opacity-0 transition-[opacity,scale] duration-200 motion-safe:scale-95 dark:opacity-100 motion-safe:dark:scale-100" />
        <span className="sr-only">Toggle theme</span>
      </TooltipTrigger>
      <TooltipContent>Toggle theme</TooltipContent>
    </Tooltip>
  )
}
