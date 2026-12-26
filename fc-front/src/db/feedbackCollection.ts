import {
  deleteFeedback,
  feedbacksQueryKey,
  getAllFeedback,
  restoreFeedback,
  type Feedback,
} from '@/api/feedbackApi'
import { queryCollectionOptions } from '@tanstack/query-db-collection'
import {
  createCollection,
  createPacedMutations,
  queueStrategy,
} from '@tanstack/react-db'

import { queryClient } from '@/lib/query-client'

export const feedbackCollection = createCollection(
  queryCollectionOptions<Feedback>({
    id: 'feedbacks',
    queryKey: feedbacksQueryKey.feedbacks(),
    queryFn: getAllFeedback,
    queryClient,
    getKey: (feedback) => feedback.id,
  }),
)

export const changeFeedback = createPacedMutations<
  { kind: 'delete' | 'restore'; feedback: Feedback },
  Feedback
>({
  onMutate: ({ kind, feedback }) => {
    if (kind === 'delete') feedbackCollection.delete(feedback.id)
    else feedbackCollection.insert(feedback)
  },
  mutationFn: async ({ transaction }) => {
    for (const mutation of transaction.mutations) {
      if (mutation.type === 'delete') {
        await deleteFeedback({ id: mutation.key })
        await feedbackCollection.utils.writeDelete(mutation.key)
      } else {
        await restoreFeedback(mutation.modified)
        await feedbackCollection.utils.writeInsert(mutation.modified)
      }
    }
  },
  strategy: queueStrategy(),
})
