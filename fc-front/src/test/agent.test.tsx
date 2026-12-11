import { useState } from 'react'
import { cleanup, render, screen } from '@testing-library/react'
import { createAgent } from '@ui-sdk/react/agent'
import { afterEach, expect, test } from 'vitest'

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'

const agent = createAgent()

afterEach(cleanup)

function FeedbackFilters() {
  const [level, setLevel] = useState('all')
  const [sort, setSort] = useState('newest')
  const [rented, setRented] = useState(false)
  const [removed, setRemoved] = useState(false)

  return (
    <div>
      <ToggleGroup
        variant="outline"
        value={[level]}
        onValueChange={(next) => setLevel(next[0] ?? 'all')}
        aria-label="Filter by rating"
      >
        <ToggleGroupItem value="all">All</ToggleGroupItem>
        <ToggleGroupItem value="5">Great</ToggleGroupItem>
        <ToggleGroupItem value="1">Poor</ToggleGroupItem>
      </ToggleGroup>
      <Select
        value={sort}
        onValueChange={(next) => next && setSort(next)}
        placeholder="Sort"
      >
        <SelectTrigger aria-label="Sort feedback">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="newest">Newest first</SelectItem>
          <SelectItem value="oldest">Oldest first</SelectItem>
        </SelectContent>
      </Select>
      <div>
        <Checkbox
          id="rented"
          checked={rented}
          onCheckedChange={(checked) => setRented(checked === true)}
        />
        <Label htmlFor="rented">Rented out</Label>
      </div>
      <AlertDialog>
        <AlertDialogTrigger render={<Button variant="destructive" />}>
          Delete feedback
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this feedback?</AlertDialogTitle>
            <AlertDialogDescription>
              It cannot be restored.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => setRemoved(true)}>
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <output aria-label="state">
        {JSON.stringify({ level, sort, rented, removed })}
      </output>
    </div>
  )
}

function readState() {
  return JSON.parse(screen.getByLabelText('state').textContent ?? '{}')
}

test('an agent can find and drive every filter through the shadcn layer', async () => {
  render(<FeedbackFilters />)

  const components = agent
    .snapshot()
    .filter((entry) => !entry.offPage && entry.component !== 'more')
  for (const entry of components) {
    expect(
      entry.label,
      `${entry.component} ${entry.ref} has no name`,
    ).toBeTruthy()
  }
  const labels = components.map((entry) => entry.label)
  for (const label of [
    'Filter by rating',
    'Sort feedback',
    'Rented out',
    'Delete feedback',
  ]) {
    expect(labels, `${label} is missing from the snapshot`).toContain(label)
  }

  const result = await agent.act({
    steps: [
      { ref: 'Filter by rating', action: 'setValue', args: [['5']] },
      { ref: 'Sort feedback', action: 'setValue', args: ['Oldest first'] },
      { ref: 'Rented out', action: 'toggle', args: [] },
      { ref: 'Delete feedback', action: 'press', args: ['Delete'] },
    ],
  })
  expect(result.ok, result.error?.message).toBe(true)
  expect(readState()).toEqual({
    level: '5',
    sort: 'oldest',
    rented: true,
    removed: true,
  })
})
