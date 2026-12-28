import { useIsMobile } from '@/hooks/use-mobile'

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from '@/components/ui/drawer'

import { FeedbackForm } from './FeedbackForm'

export default function FeedbackDialog({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const isMobile = useIsMobile()
  const handleClose = () => onOpenChange(false)

  if (isMobile) {
    return (
      <Drawer open={open} onOpenChange={onOpenChange}>
        <DrawerContent>
          <DrawerHeader className="items-center justify-center">
            <DrawerTitle>Feedback</DrawerTitle>
            <DrawerDescription>Like our service?</DrawerDescription>
          </DrawerHeader>
          <FeedbackForm onClose={handleClose} />
        </DrawerContent>
      </Drawer>
    )
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="h-auto sm:max-w-md">
        <DialogHeader className="items-center justify-center">
          <DialogTitle>Feedback</DialogTitle>
          <DialogDescription>Like our service?</DialogDescription>
        </DialogHeader>
        <FeedbackForm onClose={handleClose} />
      </DialogContent>
    </Dialog>
  )
}
