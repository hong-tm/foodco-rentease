import { Suspense, lazy } from 'react'
import { useSession } from '@/api/adminApi'
import type { StallUserAttributes } from '@server/db/userModel'

const StallDialogBody = lazy(() => import('./StallDialogBody'))

export function StallDialog({
  stall,
  onClose,
}: {
  stall: StallUserAttributes | null
  onClose: () => void
}) {
  const { data: session } = useSession()

  if (!stall || !session) return null

  return (
    <Suspense fallback={null}>
      <StallDialogBody
        stall={stall}
        role={session.user.role ?? 'user'}
        onClose={onClose}
      />
    </Suspense>
  )
}
