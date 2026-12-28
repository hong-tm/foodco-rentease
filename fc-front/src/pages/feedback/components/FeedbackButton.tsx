import { Suspense, lazy, useState } from 'react'

import { Button } from '@/components/ui/button'

const FeedbackDialog = lazy(() => import('./FeedbackDialog'))

export function FeedbackButton() {
  const [isOpen, setIsOpen] = useState(false)

  return (
    <>
      <Button
        variant="outline"
        className="flex w-full items-center justify-center gap-2"
        onClick={() => setIsOpen(true)}
      >
        Feedback without Account
      </Button>
      {isOpen ? (
        <Suspense fallback={null}>
          <FeedbackDialog open={isOpen} onOpenChange={setIsOpen} />
        </Suspense>
      ) : null}
    </>
  )
}
