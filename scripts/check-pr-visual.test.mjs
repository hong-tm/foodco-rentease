import { test } from 'node:test'
import assert from 'node:assert/strict'
import { checkPrVisual } from './check-pr-visual.mjs'

const f = (path, additions = 10, deletions = 0) => ({ path, additions, deletions })

const pr = ({ body = '', author = { login: 'yihong' }, labels = [], files = [] } = {}) => ({
  body,
  author,
  labels,
  files,
})

const withMermaid = (extra = '') => `${extra}\n\`\`\`mermaid\nflowchart TD\n  A --> B\n\`\`\`\n`

test('passes when .tsx files, a user-attachments image and mermaid are present', () => {
  const result = checkPrVisual(
    pr({
      body: withMermaid('![before](https://github.com/user-attachments/assets/abc123)'),
      files: [f('fc-front/src/components/PaymentModal.tsx'), f('fc-back/lib/permissions.ts')],
    })
  )
  assert.equal(result.ok, true)
  assert.deepEqual(result.failures, [])
})

test('fails the image rule when .tsx changed and no image is pasted', () => {
  const result = checkPrVisual(
    pr({
      body: withMermaid(),
      files: [f('fc-front/src/components/PaymentModal.tsx')],
    })
  )
  assert.equal(result.ok, false)
  assert.ok(result.failures.some((m) => /screenshot|user-attachments/.test(m)))
})

test('fails the image rule when the body only has bot badges', () => {
  const result = checkPrVisual({
    body: withMermaid('<img src="https://greptile-static-assets.s3.amazonaws.com/badges/Retrigger.svg?v=2">'),
    author: { login: 'yihong' },
    labels: [],
    files: [f('fc-front/src/components/PaymentModal.tsx')],
  })
  assert.equal(result.ok, false)
  assert.ok(result.failures.some((m) => /screenshot|user-attachments/.test(m)))
})

test('passes the image rule with a user-attachments img tag', () => {
  const result = checkPrVisual(
    pr({
      body: withMermaid('<img src="https://github.com/user-attachments/assets/xyz">'),
      files: [f('fc-front/src/components/PaymentModal.tsx')],
    })
  )
  assert.equal(result.ok, true)
})

test('passes the image rule with a bare user-images link', () => {
  const result = checkPrVisual(
    pr({
      body: withMermaid('see https://user-images.githubusercontent.com/foo/bar for the after state'),
      files: [f('fc-front/src/components/PaymentModal.tsx')],
    })
  )
  assert.equal(result.ok, true)
})

test('fails the mermaid rule when a structural file changed and the body is empty', () => {
  const result = checkPrVisual(pr({ files: [f('fc-back/lib/permissions.ts')] }))
  assert.equal(result.ok, false)
  assert.ok(result.failures.some((m) => /mermaid/.test(m)))
})

test('fails the mermaid rule when 301 lines changed without a diagram', () => {
  const result = checkPrVisual(
    pr({
      files: [f('fc-front/src/api/paymentApi.ts', 300), f('scripts/foo.ts', 1)],
    })
  )
  assert.equal(result.ok, false)
  assert.ok(result.failures.some((m) => /300/.test(m) && /lines/.test(m)))
})

test('passes the mermaid rule at exactly 300 changed lines', () => {
  const result = checkPrVisual(
    pr({
      files: [f('fc-front/src/api/paymentApi.ts', 200), f('scripts/foo.ts', 100)],
    })
  )
  assert.equal(result.ok, true)
})

test('skips bot authors', () => {
  const result = checkPrVisual(
    pr({
      author: { login: 'dependabot[bot]' },
      files: [f('fc-front/src/components/PaymentModal.tsx')],
    })
  )
  assert.equal(result.ok, true)
  assert.match(result.skipped, /bot/)
})

test('skips docs-only PRs', () => {
  const result = checkPrVisual(pr({ files: [f('README.md', 5), f('docs/guide.md', 5)] }))
  assert.equal(result.ok, true)
  assert.match(result.skipped, /docs/)
})

test('skips via the no-visual label and reason line', () => {
  const result = checkPrVisual(
    pr({
      body: 'No-visual-reason: ci only',
      labels: [{ name: 'no-visual' }],
      files: [f('fc-front/src/components/PaymentModal.tsx')],
    })
  )
  assert.equal(result.ok, true)
})

test('fails when no-visual is labeled without the reason line', () => {
  const result = checkPrVisual(
    pr({
      labels: [{ name: 'no-visual' }],
      files: [f('fc-front/src/components/PaymentModal.tsx')],
    })
  )
  assert.equal(result.ok, false)
  assert.ok(result.failures.some((m) => /No-visual-reason/.test(m)))
})

test('excludes test files from the image rule', () => {
  const result = checkPrVisual(pr({ files: [f('fc-front/src/lib/foo.test.tsx', 20)] }))
  assert.equal(result.ok, true)
})

test('excludes lockfile lines from the mermaid threshold', () => {
  const result = checkPrVisual(
    pr({
      files: [f('pnpm-lock.yaml', 500), f('scripts/foo.ts', 10)],
    })
  )
  assert.equal(result.ok, true)
})

test('excludes generated files', () => {
  const result = checkPrVisual(pr({ files: [f('fc-front/src/routeTree.gen.ts', 400)] }))
  assert.equal(result.ok, true)
})
