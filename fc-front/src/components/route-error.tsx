import { useEffect } from 'react'

import { captureException } from '@/lib/sentry'

export function RouteError({ error }: { error: unknown }) {
  useEffect(() => {
    if (error) captureException(error)
  }, [error])

  return (
    <div className="p-2">Something went wrong, please refresh the page ...</div>
  )
}
