import { test } from 'node:test'
import assert from 'node:assert/strict'
import { checkPrVisual } from './check-pr-visual.mjs'

const f = (path, additions = 10, deletions = 0) => ({ path, additions, deletions })

const pr = ({ body = '', title = '', author = { login: 'yihong' }, labels = [], files = [] } = {}) => ({
  body,
  title,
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

test('fails the image rule for an off-site user-attachments lookalike', () => {
  const result = checkPrVisual(
    pr({
      body: '![x](https://example.com/user-attachments/fake.png)',
      files: [f('fc-front/src/components/PaymentModal.tsx')],
    })
  )
  assert.equal(result.ok, false)
  assert.ok(result.failures.some((m) => /screenshot|user-attachments/.test(m)))
})

test('passes the image rule with a github user-attachments markdown image', () => {
  const result = checkPrVisual(
    pr({
      body: '![x](https://github.com/user-attachments/assets/abc)',
      files: [f('fc-front/src/components/PaymentModal.tsx')],
    })
  )
  assert.equal(result.ok, true)
})

test('passes the image rule with user-images and private-user-images links', () => {
  const result = checkPrVisual(
    pr({
      body: '![a](https://user-images.githubusercontent.com/foo/bar.png)\n<img src="https://private-user-images.githubusercontent.com/x/y?z">',
      files: [f('fc-front/src/components/PaymentModal.tsx')],
    })
  )
  assert.equal(result.ok, true)
})

test('fails the mermaid rule on an empty mermaid block', () => {
  const result = checkPrVisual(
    pr({
      body: '```mermaid\n```',
      files: [f('fc-back/lib/permissions.ts')],
    })
  )
  assert.equal(result.ok, false)
  assert.ok(result.failures.some((m) => /mermaid/.test(m)))
})

test('fails the mermaid rule when the body only mentions a mermaid fence in prose', () => {
  const result = checkPrVisual(
    pr({
      body: 'add a ```mermaid diagram here.\n\n```js\nconsole.log(1)\n```',
      files: [f('fc-back/lib/permissions.ts')],
    })
  )
  assert.equal(result.ok, false)
  assert.ok(result.failures.some((m) => /mermaid/.test(m)))
})

test('fails when the No-visual-reason line is bare', () => {
  const result = checkPrVisual(
    pr({
      body: 'No-visual-reason:',
      labels: [{ name: 'no-visual' }],
      files: [f('fc-front/src/components/PaymentModal.tsx')],
    })
  )
  assert.equal(result.ok, false)
  assert.ok(result.failures.some((m) => /No-visual-reason/.test(m)))
})

test('fails a workflow-only PR over the line threshold', () => {
  const result = checkPrVisual(pr({ files: [f('.github/workflows/ci.yml', 301)] }))
  assert.equal(result.ok, false)
  assert.ok(result.failures.some((m) => /mermaid/.test(m)))
})

test('does not treat the renovate-ui login as a bot', () => {
  const result = checkPrVisual(
    pr({
      author: { login: 'renovate-ui' },
      files: [f('fc-front/src/components/PaymentModal.tsx')],
    })
  )
  assert.equal(result.ok, false)
})

test('skips renovate[bot]', () => {
  const result = checkPrVisual(
    pr({
      author: { login: 'renovate[bot]' },
      files: [f('fc-front/src/components/PaymentModal.tsx')],
    })
  )
  assert.equal(result.ok, true)
  assert.match(result.skipped, /bot/)
})

test('treats an .mdx file alone as docs-only', () => {
  const result = checkPrVisual(pr({ files: [f('docs/guide.mdx', 20)] }))
  assert.equal(result.ok, true)
  assert.match(result.skipped, /docs/)
})

test('passes the mermaid rule for a fence indented two spaces under a list item', () => {
  const result = checkPrVisual(
    pr({
      body: '- flow:\n  ```mermaid\n  flowchart TD\n    A --> B\n  ```',
      files: [f('fc-back/lib/permissions.ts')],
    })
  )
  assert.equal(result.ok, true)
})

test('fails the mermaid rule for a four-space-indented block', () => {
  const result = checkPrVisual(
    pr({
      body: '    ```mermaid\n    flowchart TD\n      A --> B\n    ```',
      files: [f('fc-back/lib/permissions.ts')],
    })
  )
  assert.equal(result.ok, false)
  assert.ok(result.failures.some((m) => /mermaid/.test(m)))
})

test('passes the mermaid rule for a four-backtick fence', () => {
  const result = checkPrVisual(
    pr({
      body: '````mermaid\nflowchart TD\n  A --> B\n````',
      files: [f('fc-back/lib/permissions.ts')],
    })
  )
  assert.equal(result.ok, true)
})

test('fails the mermaid rule when a four-backtick opener is never closed at length', () => {
  const result = checkPrVisual(
    pr({
      body: '````mermaid\nflowchart TD\n  A --> B\n```',
      files: [f('fc-back/lib/permissions.ts')],
    })
  )
  assert.equal(result.ok, false)
  assert.ok(result.failures.some((m) => /mermaid/.test(m)))
})

test('fails when the body contains CJK characters', () => {
  const result = checkPrVisual(
    pr({
      body: withMermaid('## \u95ee\u9898\n![before](https://github.com/user-attachments/assets/abc123)'),
      files: [f('fc-front/src/components/PaymentModal.tsx')],
    })
  )
  assert.equal(result.ok, false)
  assert.ok(result.failures.some((m) => /CJK/.test(m)))
})

test('fails when the title contains CJK characters', () => {
  const result = checkPrVisual(
    pr({
      title: 'fix: \u4fee\u590d\u4ed8\u6b3e',
      body: withMermaid('![before](https://github.com/user-attachments/assets/abc123)'),
      files: [f('fc-front/src/components/PaymentModal.tsx')],
    })
  )
  assert.equal(result.ok, false)
  assert.ok(result.failures.some((m) => /CJK/.test(m)))
})

test('fails a docs-only PR whose body contains CJK characters', () => {
  const result = checkPrVisual(
    pr({ body: '## \u8bf4\u660e\n\u4e2d\u6587\u6b63\u6587', files: [f('README.md', 5)] })
  )
  assert.equal(result.ok, false)
  assert.ok(result.failures.some((m) => /CJK/.test(m)))
})

test('the no-visual escape hatch does not bypass the language rule', () => {
  const result = checkPrVisual(
    pr({
      body: 'No-visual-reason: ci only\n\u4f46\u6b63\u6587\u5939\u4e86\u4e2d\u6587',
      labels: [{ name: 'no-visual' }],
      files: [f('fc-front/src/components/PaymentModal.tsx')],
    })
  )
  assert.equal(result.ok, false)
  assert.ok(result.failures.some((m) => /CJK/.test(m)))
})
