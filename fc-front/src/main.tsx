import { StrictMode, Suspense, lazy } from 'react'
import { createRoot } from 'react-dom/client'

import './index.css'

import { QueryClientProvider } from '@tanstack/react-query'
import { RouterProvider, createRouter } from '@tanstack/react-router'

import { queryClient } from '@/lib/query-client'

import { RouteError } from '@/components/route-error'
import { ThemeProvider } from '@/components/theme-provider'

import { routeTree } from './routeTree.gen'

const ReactQueryDevtools = import.meta.env.DEV
  ? lazy(() =>
      import('@tanstack/react-query-devtools').then((m) => ({
        default: m.ReactQueryDevtools,
      })),
    )
  : null

function scheduleSentryInit() {
  const run = () => {
    void import('@sentry/react').then((Sentry) => {
      Sentry.init({
        dsn:
          import.meta.env.VITE_SENTRY_DSN ??
          'https://b9dbcd2dee8f1c3285c6c88eb43c7dca@o4509593903497216.ingest.us.sentry.io/4512437299249152',
        release: import.meta.env.VITE_SENTRY_RELEASE || undefined,
        environment: import.meta.env.MODE,
        tracesSampleRate: 0.1,
      })
    })
  }
  const scheduleIdle = () => {
    if (typeof globalThis.requestIdleCallback === 'function') {
      globalThis.requestIdleCallback(run, { timeout: 5000 })
    } else {
      globalThis.setTimeout(run, 1500)
    }
  }
  if (document.readyState === 'complete') {
    scheduleIdle()
  } else {
    window.addEventListener('load', scheduleIdle, { once: true })
  }
}

scheduleSentryInit()

const router = createRouter({
  routeTree,
  context: { queryClient },
  defaultPreload: 'intent',
  defaultPreloadStaleTime: 0,
  scrollRestoration: true,
  defaultStructuralSharing: true,
  defaultErrorComponent: RouteError,
  notFoundMode: 'root',
})

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router
  }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <ThemeProvider defaultTheme="system" storageKey="vite-ui-theme">
        {ReactQueryDevtools ? (
          <Suspense fallback={null}>
            <ReactQueryDevtools initialIsOpen={false} />
          </Suspense>
        ) : null}
        <RouterProvider router={router} />
      </ThemeProvider>
    </QueryClientProvider>
  </StrictMode>,
)
