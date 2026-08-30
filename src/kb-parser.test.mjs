import test from 'node:test'
import assert from 'node:assert/strict'
import { parseMarkdownConcept, parseBundleFiles } from './kb-parser.mjs'

test('parseMarkdownConcept reads OKF metadata from frontmatter', () => {
  const md = `---
id: javascript/fundamentals/variables
title: Variables and declarations
type: Concept
status: stable
trust: human-reviewed
stale: false
tags:
  - javascript
  - fundamentals
---

# Variables

Use let, const, and var deliberately.`

  const concept = parseMarkdownConcept('variables.md', md, 0)

  assert.equal(concept.id, 'javascript/fundamentals/variables')
  assert.equal(concept.title, 'Variables and declarations')
  assert.equal(concept.type, 'Concept')
  assert.deepEqual(concept.tags, ['javascript', 'fundamentals'])
  assert.equal(concept.body.trim().startsWith('# Variables'), true)
  // Legacy bare `trust`/`stale` fields (pre-dating OKF v0.2's verified/stale_after model) still work.
  assert.equal(concept.trust, 'human-reviewed')
  assert.equal(concept.stale, false)
})

test('parseMarkdownConcept derives trust from `verified` per OKF v0.2 §5.3', () => {
  const humanReviewed = parseMarkdownConcept('a.md', `---\ntype: Concept\nverified: { by: human:alice, at: 2026-06-25T09:00:00Z }\n---\n`, 0)
  assert.equal(humanReviewed.trust, 'human-reviewed')

  const machineConfirmed = parseMarkdownConcept('b.md', `---\ntype: Concept\nverified: { by: process:nightly, at: 2026-06-25T09:00:00Z }\n---\n`, 0)
  assert.equal(machineConfirmed.trust, 'machine-confirmed')

  const unverified = parseMarkdownConcept('c.md', `---\ntype: Concept\n---\n`, 0)
  assert.equal(unverified.trust, 'unverified')

  const verifiedList = parseMarkdownConcept('d.md', `---\ntype: Concept\nverified:\n  - { by: process:ci, at: 2026-06-25T09:00:00Z }\n  - { by: human:bob, at: 2026-06-26T09:00:00Z }\n---\n`, 0)
  assert.equal(verifiedList.trust, 'human-reviewed')
})

test('parseMarkdownConcept derives staleness from `stale_after` per OKF v0.2 §5.5', () => {
  const stale = parseMarkdownConcept('a.md', `---\ntype: Concept\nstale_after: 2020-01-01T00:00:00Z\n---\n`, 0)
  assert.equal(stale.stale, true)

  const fresh = parseMarkdownConcept('b.md', `---\ntype: Concept\nstale_after: 2099-01-01T00:00:00Z\n---\n`, 0)
  assert.equal(fresh.stale, false)

  const absent = parseMarkdownConcept('c.md', `---\ntype: Concept\n---\n`, 0)
  assert.equal(absent.stale, false)
})

test('parseMarkdownConcept reads `generated.by` per OKF v0.2 §5.2', () => {
  const concept = parseMarkdownConcept('a.md', `---\ntype: Concept\ngenerated: { by: claude/sonnet-5, at: 2026-06-20T22:53:05Z }\n---\n`, 0)
  assert.equal(concept.generated, 'claude/sonnet-5')
})

test('parseMarkdownConcept extracts relative markdown links into `links`', () => {
  const md = `---
id: fundamentals/variables
title: Variables
type: Concept
---

See [functions](./functions.md) and [objects](./objects.md#literals).`

  const concept = parseMarkdownConcept('variables.md', md, 0)

  assert.deepEqual(concept.links, ['./functions.md', './objects.md'])
})

test('parseBundleFiles ignores index, log, and agents files', async () => {
  const files = [
    new File(['---\nid: javascript/fundamentals/variables\ntitle: Variables\ntype: Concept\nstatus: stable\ntrust: human-reviewed\nstale: false\n---\n\nHello'], 'variables.md', { type: 'text/markdown' }),
    new File(['---\nkind: bundle\n---\n'], 'index.md', { type: 'text/markdown' }),
    new File(['---\nkind: log\n---\n'], 'log.md', { type: 'text/markdown' }),
    new File(['# Agent Guide\n'], 'AGENTS.md', { type: 'text/markdown' }),
  ]

  const concepts = await parseBundleFiles(files)
  assert.equal(concepts.length, 1)
  assert.equal(concepts[0].id, 'javascript/fundamentals/variables')
})

test('parseBundleFiles also ignores user-configured file names', async () => {
  const files = [
    new File(['---\nid: javascript/fundamentals/variables\ntitle: Variables\ntype: Concept\nstatus: stable\ntrust: human-reviewed\nstale: false\n---\n\nHello'], 'variables.md', { type: 'text/markdown' }),
    new File(['# Draft notes\n'], 'DRAFT.md', { type: 'text/markdown' }),
  ]

  const concepts = await parseBundleFiles(files, ['draft.md'])
  assert.equal(concepts.length, 1)
  assert.equal(concepts[0].id, 'javascript/fundamentals/variables')
})

test('parseBundleFiles ignores reserved files at any directory depth', async () => {
  const files = [
    new File(['---\nid: fundamentals/variables\ntitle: Variables\ntype: Concept\n---\n\nHello'], 'fundamentals/variables.md', { type: 'text/markdown' }),
    new File(['# Section index\n'], 'fundamentals/index.md', { type: 'text/markdown' }),
    new File(['# Section log\n'], 'fundamentals/log.md', { type: 'text/markdown' }),
  ]

  const concepts = await parseBundleFiles(files)
  assert.equal(concepts.length, 1)
  assert.equal(concepts[0].id, 'fundamentals/variables')
})
