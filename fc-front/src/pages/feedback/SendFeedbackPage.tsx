import { PageHeader } from '@/pages/dashboard/components/PageHeader'
import { useNavigate } from '@tanstack/react-router'

import { Panel, PanelHeader } from '@/components/ui/panel'

import { FeedbackForm } from './components/FeedbackForm'

export function SendFeedbackPage() {
  const navigate = useNavigate()

  return (
    <div className="flex flex-col gap-4 md:gap-5">
      <PageHeader title="Send feedback">
        Rate a stall and tell us how it went.
      </PageHeader>
      <Panel className="max-w-xl">
        <PanelHeader
          title="Your feedback"
          meta="All three fields are required."
        />
        <FeedbackForm
          className="px-0"
          onClose={() => navigate({ to: '/dashboard' })}
        />
      </Panel>
    </div>
  )
}
