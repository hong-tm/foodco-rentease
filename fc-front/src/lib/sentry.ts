const SENTRY_DSN =
  import.meta.env.VITE_SENTRY_DSN ??
  'https://b9dbcd2dee8f1c3285c6c88eb43c7dca@o4509593903497216.ingest.us.sentry.io/4512437299249152'

type SentryModule = {
  init: typeof import('@sentry/react').init
  captureException: typeof import('@sentry/react').captureException
}

let sentryPromise: Promise<SentryModule | null> | null = null
let scheduled = false
const pendingErrors: unknown[] = []

function loadSentry(): Promise<SentryModule | null> {
  if (!import.meta.env.PROD || !SENTRY_DSN) return Promise.resolve(null)
  if (!sentryPromise) {
    sentryPromise = import('@sentry/react')
      .then(({ init, captureException }) => {
        init({
          dsn: SENTRY_DSN,
          release: import.meta.env.VITE_SENTRY_RELEASE || undefined,
          environment: import.meta.env.MODE,
          tracesSampleRate: 0.1,
        })
        while (pendingErrors.length > 0) {
          captureException(pendingErrors.shift())
        }
        return { init, captureException }
      })
      .catch(() => null)
  }
  return sentryPromise
}

export function captureException(error: unknown) {
  if (!import.meta.env.PROD || !SENTRY_DSN) return
  if (sentryPromise) {
    void sentryPromise.then((mod) => mod?.captureException(error))
    return
  }
  pendingErrors.push(error)
  void loadSentry()
}

export function scheduleSentryInit() {
  if (scheduled || !import.meta.env.PROD || !SENTRY_DSN) return
  scheduled = true

  const onError = (event: ErrorEvent) => {
    if (event.error) captureException(event.error)
  }
  const onRejection = (event: PromiseRejectionEvent) => {
    if (event.reason) captureException(event.reason)
  }
  window.addEventListener('error', onError)
  window.addEventListener('unhandledrejection', onRejection)

  const start = () => {
    window.removeEventListener('error', onError)
    window.removeEventListener('unhandledrejection', onRejection)
    void loadSentry()
  }

  const queueIdle = () => {
    window.setTimeout(() => {
      if ('requestIdleCallback' in window) {
        window.requestIdleCallback(start, { timeout: 2000 })
      } else {
        start()
      }
    }, 2500)
  }

  if (document.readyState === 'complete') {
    queueIdle()
  } else {
    window.addEventListener('load', queueIdle, { once: true })
  }
}
