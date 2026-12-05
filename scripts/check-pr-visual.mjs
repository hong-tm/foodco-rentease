#!/usr/bin/env node
import { readFileSync } from 'node:fs'

const FRONT_ROOTS = ['fc-front/']
const SKIP_PATH = /(^|\/)(?:node_modules|dist|build|webpage|coverage)(\/|$)/
const TEST_PATH = /(?:\.test\.|\.spec\.|\.e2e\.|\/__tests__\/|\/tests?\/)/
const GENERATED_PATH = /(?:\.gen\.|(^|\/)generated(\/|$))/
const LOCKFILE = /(?:package-lock\.json|pnpm-lock\.yaml|yarn\.lock|bun\.lockb|poetry\.lock)$/
const DOC_PATH = /(?:\.mdx?$|(^|\/)docs?(\/|$))/
const BOT_AUTHOR = /\[bot\]$/i
const VISUAL_EXT = /\.(?:tsx|jsx|css|scss|sass|svg|png|jpe?g|webp|gif)$/i
const STRUCTURAL_SEGMENT = /(?:^|\/)(?:routes?|db|database|migrations?|schemas?|middleware|policies)(?=[\/.]|$)/
const STRUCTURAL_NAME = /(?:permission|auth|guard|state|machine|polic(?:y|ies)|rbac|role|schema|migration|acl|middleware)/i
const ASSET_URL = /^https?:\/\/(?:github\.com\/user-attachments\/|(?:user-images|private-user-images|user-attachments)\.githubusercontent\.com\/)/
const BODY_URL = /https?:\/\/[^\s<>"')]+/g
const ESCAPE_REASON = /^No-visual-reason:[ \t]*\S/m
const CJK = /[\u3400-\u4dbf\u4e00-\u9fff\u3000-\u303f\uff00-\uffef\uf900-\ufaff]/
const MAX_LISTED = 3
const LINE_THRESHOLD = 300

const isTest = (p) => TEST_PATH.test(p)
const isNoise = (p) => LOCKFILE.test(p) || GENERATED_PATH.test(p) || SKIP_PATH.test(p)
const isDoc = (p) => DOC_PATH.test(p)

function isVisual(p) {
  return !isTest(p) && !isNoise(p) && FRONT_ROOTS.some((r) => p.startsWith(r)) && VISUAL_EXT.test(p)
}

function isStructural(p) {
  return !isTest(p) && !isNoise(p) && (STRUCTURAL_SEGMENT.test(p) || STRUCTURAL_NAME.test(p.split('/').pop()))
}

function assetUrls(body) {
  return (body.match(BODY_URL) || []).filter((u) => ASSET_URL.test(u))
}

function hasMermaid(body) {
  const lines = body.split(/\r?\n/)
  let fence = 0
  let content = false
  for (const line of lines) {
    const open = line.match(/^ {0,3}(`{3,})mermaid\s*$/)
    const close = line.match(/^ {0,3}(`{3,})\s*$/)
    if (!fence && open) {
      fence = open[1].length
      content = false
    } else if (fence && close && close[1].length >= fence) {
      if (content) return true
      fence = 0
    } else if (fence && /\S/.test(line) && !close) content = true
  }
  return false
}

export function checkPrVisual(pr) {
  const body = pr.body ?? ''
  const title = pr.title ?? ''
  const labels = (pr.labels ?? []).map((l) => (typeof l === 'string' ? l : l.name ?? '')).filter(Boolean)
  const author = pr.author?.login ?? ''
  const files = (pr.files ?? []).map((f) => ({
    path: f.path ?? f,
    additions: Number(f.additions ?? 0),
    deletions: Number(f.deletions ?? 0),
  }))
  const hasLabel = labels.includes('no-visual')
  const hasReason = ESCAPE_REASON.test(body)
  const live = files.filter((f) => !isNoise(f.path))

  const failures = []
  if (CJK.test(body) || CJK.test(title))
    failures.push(
      'the title or body contains CJK characters; write the PR title and body in English only, including mermaid labels and image alt text'
    )

  if (BOT_AUTHOR.test(author)) return { ok: true, skipped: `bot author ${author}` }
  if (failures.length === 0 && live.length > 0 && live.every((f) => isDoc(f.path))) return { ok: true, skipped: 'docs-only PR' }
  if (failures.length === 0 && hasLabel && hasReason) return { ok: true, skipped: 'no-visual escape hatch' }

  const visualFiles = files.filter((f) => isVisual(f.path)).map((f) => f.path)
  const structuralFiles = files.filter((f) => isStructural(f.path)).map((f) => f.path)
  const lines = live.reduce((n, f) => n + f.additions + f.deletions, 0)

  const needImage = visualFiles.length > 0
  const needMermaid = structuralFiles.length > 0 || lines > LINE_THRESHOLD
  const list = (ps) => {
    const head = ps.slice(0, MAX_LISTED).join(', ')
    return ps.length > MAX_LISTED ? `${head} (+${ps.length - MAX_LISTED} more)` : head
  }

  if (needImage && assetUrls(body).length === 0)
    failures.push(
      `frontend files changed (${list(visualFiles)}) but the body has no screenshot or recording: paste one into the PR body so it lands on github.com/user-attachments; badge imgs and off-site image hosts do not count`
    )
  if (needMermaid && !hasMermaid(body))
    failures.push(
      `structural change (${list(structuralFiles)}) or ${lines} changed lines (> ${LINE_THRESHOLD}) but the body has no \`\`\`mermaid diagram of the flow, permission, state or architecture change`
    )
  if (hasLabel && !hasReason && (needImage || needMermaid))
    failures.push(
      "PR is labeled no-visual but the body has no 'No-visual-reason:' line; add that line with the reason, or drop the label and add the visuals"
    )

  return { ok: failures.length === 0, failures }
}

function main() {
  const arg = process.argv.indexOf('--input')
  if (arg === -1 || !process.argv[arg + 1]) {
    console.error('check-pr-visual: usage: node scripts/check-pr-visual.mjs --input pr.json')
    process.exit(2)
  }
  const pr = JSON.parse(readFileSync(process.argv[arg + 1], 'utf8'))
  const { ok, skipped, failures } = checkPrVisual(pr)
  if (!ok) {
    for (const f of failures) console.error(`✗ pr-visual: ${f}`)
    console.error('pr-visual: PR body is not reviewable on its own; fix the body, or label no-visual + add a No-visual-reason: line.')
    process.exit(1)
  }
  console.log(`pr-visual: ${skipped ? `skipped (${skipped})` : 'ok'}`)
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop())) main()
