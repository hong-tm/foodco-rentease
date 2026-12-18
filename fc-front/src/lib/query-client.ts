import { QueryClient } from '@tanstack/react-query'

type BootstrapPayload = {
  queries?: Array<{ key: unknown[]; data: unknown }>
}

declare global {
  interface Window {
    __FOODCO_BOOTSTRAP__?: BootstrapPayload
  }
}

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60,
      refetchOnWindowFocus: false,
    },
  },
})

if (typeof window !== 'undefined' && window.__FOODCO_BOOTSTRAP__?.queries) {
  const updatedAt = Date.now()
  for (const entry of window.__FOODCO_BOOTSTRAP__.queries) {
    queryClient.setQueryData(entry.key, entry.data, { updatedAt })
  }
  delete window.__FOODCO_BOOTSTRAP__
}
