import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'

import StallUtilitiesForm from './StallUtilitiesForm'

export default function NewUtilityBillSheet({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="overflow-y-auto">
        <SheetHeader>
          <SheetTitle>New bill</SheetTitle>
          <SheetDescription>
            The stall's tenant sees it as a pending payment.
          </SheetDescription>
        </SheetHeader>
        <div className="px-4 pb-4">
          <StallUtilitiesForm onDone={() => onOpenChange(false)} />
        </div>
      </SheetContent>
    </Sheet>
  )
}
