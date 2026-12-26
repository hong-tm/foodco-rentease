import {
  fetchNotifications,
  notificationsQueryKey,
  updateAppointmentStatus,
  type NotificationAttributes,
} from '@/api/notificationApi'
import { queryCollectionOptions } from '@tanstack/query-db-collection'
import {
  createCollection,
  createPacedMutations,
  queueStrategy,
  useLiveQuery,
} from '@tanstack/react-db'

import { queryClient } from '@/lib/query-client'

export type AppointmentDecision = boolean | null

export const notificationsCollection = createCollection(
  queryCollectionOptions<NotificationAttributes>({
    id: 'notifications',
    queryKey: notificationsQueryKey.notifications(),
    queryFn: fetchNotifications,
    queryClient,
    getKey: (notification) => notification.notificationId,
  }),
)

export function useNotificationRows(enabled = true) {
  const live = useLiveQuery((q) =>
    enabled ? q.from({ n: notificationsCollection }) : undefined,
  )
  const failed = live.status === 'error' || live.status === 'crashed'
  return {
    data: live.isReady ? live.data : undefined,
    isLoading: live.status === 'loading' || live.status === 'idle',
    error: failed ? new Error('Failed to load appointments') : null,
    refetch: () => notificationsCollection.utils.refetch(),
  }
}

export const decideAppointment = createPacedMutations<
  { id: number; decision: AppointmentDecision },
  NotificationAttributes
>({
  onMutate: ({ id, decision }) => {
    notificationsCollection.update(id, (draft) => {
      draft.notificationRead = decision
    })
  },
  mutationFn: async ({ transaction }) => {
    const rows = transaction.mutations.map((mutation) => mutation.modified)
    for (const row of rows) {
      await updateAppointmentStatus({
        notificationId: row.notificationId,
        notificationRead: row.notificationRead,
        stallNumber: row.stallNumber,
      })
    }
    await notificationsCollection.utils.writeBatch(() => {
      for (const row of rows) notificationsCollection.utils.writeUpdate(row)
    })
  },
  strategy: queueStrategy(),
})
