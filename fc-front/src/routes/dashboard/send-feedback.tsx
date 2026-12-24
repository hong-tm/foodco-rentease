import { SendFeedbackPage } from '@/pages/feedback/SendFeedbackPage'
import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/dashboard/send-feedback')({
  component: SendFeedbackPage,
})
