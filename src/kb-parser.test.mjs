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
