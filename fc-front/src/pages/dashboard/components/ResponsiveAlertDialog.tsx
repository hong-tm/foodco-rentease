import { useIsMobile } from '@/hooks/use-mobile'

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from '@/components/ui/drawer'

type ActionFunctionButtonProps = {
  title: string
  description?: string
  /** Names the verb on the confirm button. Generic "Continue" when omitted. */
  confirmLabel?: string
  onClick: () => void
  open: boolean
  setOpen: React.Dispatch<React.SetStateAction<boolean>>
}

export function ResponsiveAlertDialog({
  title,
  description,
  confirmLabel = 'Continue',
  onClick,
  open,
  setOpen,
}: ActionFunctionButtonProps) {
  const isMobile = useIsMobile()

  if (isMobile) {
    return (
      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerContent>
          <DrawerHeader>
            <DrawerTitle>{title}</DrawerTitle>
            <DrawerDescription>{description}</DrawerDescription>
          </DrawerHeader>
          <DrawerFooter>
            <Button
              variant="default"
              size="default"
              className="w-full"
              onClick={() => {
                onClick()
                setOpen(false)
              }}
            >
              {confirmLabel}
            </Button>
            <DrawerClose
              render={
                <Button
                  variant="ghost"
                  size="default"
                  className="w-full"
                  onClick={() => setOpen(false)}
                />
              }
            >
              Cancel
            </DrawerClose>
          </DrawerFooter>
        </DrawerContent>
        <DrawerClose />
      </Drawer>
    )
  }

  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel onClick={() => setOpen(false)}>
            Cancel
          </AlertDialogCancel>
          <AlertDialogAction
            onClick={() => {
              onClick()
              setOpen(false)
            }}
          >
            {confirmLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
