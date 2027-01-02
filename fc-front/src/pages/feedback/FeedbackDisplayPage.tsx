import { useState } from 'react'
import { type Feedback } from '@/api/feedbackApi'
import { changeFeedback } from '@/db/actions'
import { feedbackCollection } from '@/db/collections'
import { PageHeader } from '@/pages/dashboard/components/PageHeader'
import { useLiveQuery } from '@tanstack/react-db'
import {
  AngryIcon,
  FrownIcon,
  LaughIcon,
  SmileIcon,
  Trash2Icon,
} from 'lucide-react'

import { countLabel, formatDate } from '@/lib/format'
import { ratingColor } from '@/lib/rating'
import { cn } from '@/lib/utils'

import { Button } from '@/components/ui/button'
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemMedia,
  ItemTitle,
} from '@/components/ui/item'
import {
  Panel,
  PanelEmpty,
  PanelError,
  PanelHeader,
  PanelRowsSkeleton,
  TableRowsSkeleton,
} from '@/components/ui/panel'
import {
  PanelToolbar,
  SearchField,
  TablePager,
  TablePanel,
  usePager,
} from '@/components/ui/panel-parts'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { offerUndo } from '@/components/undo-action'

const mood: Record<
  Feedback['happiness'],
  { label: string; icon: typeof LaughIcon; tone: string; bar: string }
> = {
  4: {
    label: 'Very happy',
    icon: LaughIcon,
    tone: 'bg-positive-soft text-positive-ink',
    bar: 'var(--positive)',
  },
  3: {
    label: 'Happy',
    icon: SmileIcon,
    tone: 'bg-muted text-muted-foreground',
    bar: 'var(--chart-1)',
  },
  2: {
    label: 'Unhappy',
    icon: FrownIcon,
    tone: 'bg-warning-soft text-warning-ink',
    bar: 'var(--chart-3)',
  },
  1: {
    label: 'Angry',
    icon: AngryIcon,
    tone: 'bg-negative-soft text-negative-ink',
    bar: 'var(--destructive)',
  },
}
const levels = [4, 3, 2, 1] as const

type Sort = 'new' | 'low'

export function FeedbackDisplayPage() {
  const live = useLiveQuery({
    query: (q) => q.from({ feedback: feedbackCollection }),
  })
  const data = live.data
  // CollectionStatus: idle | loading | ready | error | crashed | cleaned-up
  const isPending = live.status === 'loading' || live.status === 'idle'
  const error =
    live.status === 'error' || live.status === 'crashed'
      ? new Error('Failed to load feedback')
      : null
  const refetch = () => feedbackCollection.utils.refetch()
  const [level, setLevel] = useState('all')
  const [stall, setStall] = useState('all')
  const [sort, setSort] = useState<Sort>('new')
  const [search, setSearch] = useState('')

  const all = data ?? []
  const countOf = (happiness: number) =>
    all.filter((feedback) => feedback.happiness === happiness).length
  const average = all.length
    ? all.reduce((sum, feedback) => sum + feedback.happiness, 0) / all.length
    : 0
  const unhappy = countOf(1) + countOf(2)

  const stalls = [...new Set(all.map((feedback) => feedback.stall))].sort(
    (a, b) => a - b,
  )
  const ranking = stalls
    .map((number) => {
      const own = all.filter((feedback) => feedback.stall === number)
      return {
        number,
        count: own.length,
        average: own.reduce((sum, f) => sum + f.happiness, 0) / own.length,
      }
    })
    .sort((a, b) => a.average - b.average || a.number - b.number)

  const query = search.trim().toLowerCase()
  const rows = all
    .filter(
      (feedback) =>
        (level === 'all' || String(feedback.happiness) === level) &&
        (stall === 'all' || String(feedback.stall) === stall) &&
        (!query || feedback.feedbackContent?.toLowerCase().includes(query)),
    )
    .sort((a, b) =>
      sort === 'low' && a.happiness !== b.happiness
        ? a.happiness - b.happiness
        : new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    )
  const pager = usePager(rows, 12, `${level}|${stall}|${sort}|${query}`)

  return (
    <div className="flex flex-col gap-4 md:gap-5">
      <PageHeader title="Feedback">
        {live.status === 'ready'
          ? `${countLabel(all.length, 'response')} across ${countLabel(stalls.length, 'stall')}. Average rating ${average.toFixed(1)} of 4, with ${unhappy} unhappy or angry.`
          : 'What customers say about each stall.'}
      </PageHeader>

      {error ? (
        <Panel>
          <PanelError what="feedback" onRetry={() => refetch()} />
        </Panel>
      ) : null}

      {!error ? (
        <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
          <TablePanel>
            <PanelToolbar>
              <ToggleGroup
                variant="outline"
                value={[level]}
                onValueChange={(next) => setLevel(next[0] ?? 'all')}
                aria-label="Filter by rating"
                className="max-lg:grid max-lg:w-full max-lg:grid-cols-2 max-lg:gap-2 max-lg:shadow-none"
              >
                <ToggleGroupItem
                  value="all"
                  className="px-3 max-lg:col-span-2 max-lg:h-11 max-lg:rounded-md max-lg:shadow-xs"
                >
                  All
                </ToggleGroupItem>
                {levels.map((value) => {
                  const Icon = mood[value].icon
                  return (
                    <ToggleGroupItem
                      key={value}
                      value={String(value)}
                      aria-label={
                        isPending
                          ? mood[value].label
                          : `${mood[value].label}, ${countOf(value)}`
                      }
                      title={mood[value].label}
                      className="gap-1.5 px-2.5 max-lg:h-11 max-lg:justify-start max-lg:gap-1 max-lg:rounded-md max-lg:px-2 max-lg:shadow-xs max-lg:data-[variant=outline]:border-l lg:flex-none lg:pr-3"
                    >
                      <Icon />
                      <span>{mood[value].label}</span>
                      <span className="text-muted-foreground min-w-[2ch] tabular-nums">
                        {isPending ? null : countOf(value)}
                      </span>
                    </ToggleGroupItem>
                  )
                })}
              </ToggleGroup>
              {/* Second row: search grows, the two selects close it on one right edge. */}
              <div className="flex w-full flex-wrap gap-2">
                <SearchField
                  value={search}
                  onChange={setSearch}
                  placeholder="Search comments"
                  label="Search comments"
                  className="md:w-auto md:flex-1"
                />
                <Select
                  value={stall}
                  onValueChange={(next) => next && setStall(next)}
                >
                  <SelectTrigger
                    aria-label="Filter by stall"
                    className="w-32 max-md:h-11 max-md:flex-1"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All stalls</SelectItem>
                    {stalls.map((number) => (
                      <SelectItem key={number} value={String(number)}>
                        Stall {number}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Select
                  value={sort}
                  onValueChange={(value) => setSort(value as Sort)}
                >
                  <SelectTrigger
                    aria-label="Sort feedback"
                    className="w-36 max-md:h-11 max-md:flex-1"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="new">Newest first</SelectItem>
                    <SelectItem value="low">Lowest rating</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </PanelToolbar>
            {isPending ? (
              <TableRowsSkeleton
                rows={8}
                rowClassName="h-18"
                headClassName="hidden"
              />
            ) : null}
            {!isPending && pager.total === 0 ? (
              <p className="type-body text-muted-foreground px-4 py-8 text-center">
                No feedback matches these filters.
              </p>
            ) : null}
            {pager.total > 0 ? (
              <ul className="divide-y">
                {pager.rows.map((feedback) => (
                  <li key={feedback.id}>
                    <FeedbackRow feedback={feedback} />
                  </li>
                ))}
              </ul>
            ) : null}
            {!isPending ? <TablePager pager={pager} noun="response" /> : null}
          </TablePanel>

          <div className="flex flex-col gap-4 xl:sticky xl:top-16 xl:max-h-[calc(100svh-5rem)] xl:[scrollbar-width:thin] xl:overflow-y-auto xl:overscroll-contain">
            <Panel>
              <PanelHeader title="Ratings" meta="Share of all responses" />
              {all.length === 0 && !isPending ? (
                <PanelEmpty>No feedback yet.</PanelEmpty>
              ) : null}
              <div
                aria-hidden="true"
                className="flex h-2 gap-0.5 overflow-hidden rounded-full"
              >
                {levels.map((value) =>
                  countOf(value) ? (
                    <span
                      key={value}
                      style={{
                        flexGrow: countOf(value),
                        background: mood[value].bar,
                      }}
                    />
                  ) : null,
                )}
              </div>
              <ul className="flex flex-col gap-1">
                {levels.map((value) => (
                  <li key={value} className="type-body flex items-center gap-2">
                    <span
                      aria-hidden="true"
                      className="size-2 rounded-full"
                      style={{ background: mood[value].bar }}
                    />
                    <span className="text-muted-foreground flex-1">
                      {mood[value].label}
                    </span>
                    {isPending ? (
                      <Skeleton className="h-3 w-14" />
                    ) : (
                      <>
                        <span className="font-medium tabular-nums">
                          {countOf(value)}
                        </span>
                        <span className="text-muted-foreground w-10 text-right tabular-nums">
                          {all.length
                            ? `${Math.round((countOf(value) / all.length) * 100)}%`
                            : '—'}
                        </span>
                      </>
                    )}
                  </li>
                ))}
              </ul>
            </Panel>
            <Panel>
              <PanelHeader title="By stall" meta="Lowest average first" />
              {isPending ? (
                <PanelRowsSkeleton rows={8} rowClassName="h-11 md:h-8" />
              ) : null}
              <ul className="-mx-2 flex flex-col">
                {ranking.map((row) => {
                  const selected = stall === String(row.number)
                  return (
                    <li key={row.number}>
                      <button
                        type="button"
                        aria-pressed={selected}
                        onClick={() =>
                          setStall(selected ? 'all' : String(row.number))
                        }
                        className={cn(
                          'type-body focus-visible:ring-ring grid min-h-11 w-full cursor-pointer grid-cols-[56px_minmax(0,1fr)_28px] items-center gap-2 rounded-md px-2 text-left outline-none focus-visible:ring-2 md:min-h-8',
                          selected ? 'bg-brand-soft' : 'hover:bg-accent',
                        )}
                      >
                        <span className="text-muted-foreground">
                          Stall {row.number}
                        </span>
                        <span className="bg-muted h-1.5 overflow-hidden rounded-full">
                          <span
                            className="block h-full rounded-full"
                            style={{
                              width: `${(row.average / 4) * 100}%`,
                              background: ratingColor(row.average),
                            }}
                          />
                        </span>
                        <span
                          className={cn(
                            'text-right font-medium tabular-nums',
                            row.average < 2.5 && 'text-negative-ink',
                          )}
                        >
                          {row.average.toFixed(1)}
                        </span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            </Panel>
          </div>
        </div>
      ) : null}
    </div>
  )
}

function FeedbackRow({ feedback }: { feedback: Feedback }) {
  const rating = mood[feedback.happiness]
  const Icon = rating.icon

  return (
    <Item
      data-feedback-id={feedback.id}
      className="items-start rounded-none border-0 px-4 py-3 md:px-5"
    >
      <ItemMedia
        className={cn('size-8 rounded-full', rating.tone)}
        title={rating.label}
        aria-label={rating.label}
      >
        <Icon className="size-4" />
      </ItemMedia>
      <ItemContent className="min-w-0 gap-1">
        <ItemTitle className="type-meta text-muted-foreground w-full font-normal">
          <span className="text-foreground font-medium">
            Stall {feedback.stall}
          </span>
          <span>{formatDate(feedback.createdAt)}</span>
          <span className="type-id">#{feedback.id}</span>
        </ItemTitle>
        <ItemDescription
          className={cn(
            'type-body line-clamp-none break-words',
            feedback.feedbackContent ? 'text-foreground' : 'italic',
          )}
        >
          {feedback.feedbackContent || 'No comment left.'}
        </ItemDescription>
      </ItemContent>
      <ItemActions>
        <Button
          variant="ghost"
          size="icon"
          aria-label={`Delete feedback ${feedback.id}`}
          className="text-muted-foreground hover:text-destructive size-8 max-md:size-11"
          onClick={() => deleteWithUndo(feedback)}
        >
          <Trash2Icon className="size-4" />
        </Button>
      </ItemActions>
    </Item>
  )
}

function revealRestoredRow(id: number) {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

  let tries = 30
  const find = () => {
    const row = document.querySelector(`[data-feedback-id="${id}"]`)
    if (!row) {
      if (--tries > 0) requestAnimationFrame(find)
      return
    }
    row.classList.add('animate-undo-restore')
    row.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
    window.setTimeout(() => row.classList.remove('animate-undo-restore'), 1300)
  }
  requestAnimationFrame(find)
}

function deleteWithUndo(row: Feedback) {
  const feedback: Feedback = {
    id: row.id,
    happiness: row.happiness,
    stall: row.stall,
    feedbackContent: row.feedbackContent,
    createdAt: row.createdAt,
  }
  const change = changeFeedback({ kind: 'delete', feedback })
  offerUndo(change, {
    message: `Feedback ${feedback.id} deleted`,
    failed: `Could not delete feedback ${feedback.id}. It is back in the list.`,
    undo: () => changeFeedback({ kind: 'restore', feedback }),
    onUndone: () => revealRestoredRow(feedback.id),
  })
}
