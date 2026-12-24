import { useEffect } from 'react'

export function RouteError({ error }: { error: unknown }) {
  useEffect(() => {
    if (error) {
      void import('@sentry/react').then((Sentry) => {
        Sentry.captureException(error)
      })
    }
  }, [error])

  return (
    <div className="p-2">Something went wrong, please refresh the page ...</div>
  )
}
