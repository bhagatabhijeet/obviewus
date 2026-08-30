import { load } from 'js-yaml'

const DEFAULT_TYPE = 'Concept'
const DEFAULT_STATUS = 'stable'
const DEFAULT_TRUST = 'unverified'
const DEFAULT_DESCRIPTION = 'Imported OKF concept'

function asString(value) {
  if (typeof value === 'string') return value.trim()
  if (typeof value === 'number' || typeof value === 'boolean') return String(value)
  return undefined
}

function asStringArray(value) {
  if (Array.isArray(value)) return value.map((item) => String(item).trim()).filter(Boolean)
  if (typeof value === 'string') return value.split(',').map((item) => item.trim()).filter(Boolean)
  return []
}

function isHumanActor(actor) {
  return typeof actor === 'string' && actor.startsWith('human:')
}

function asVerifiedEntries(value) {
  if (Array.isArray(value)) return value.filter((entry) => entry && typeof entry === 'object')
  if (value && typeof value === 'object') return [value]
  return []
}

function deriveTrust(data) {
  const entries = asVerifiedEntries(data.verified)
  if (entries.length > 0) return entries.some((entry) => isHumanActor(entry.by)) ? 'human-reviewed' : 'machine-confirmed'
  return asString(data.trust) ?? DEFAULT_TRUST
}

function deriveStale(data) {
  const staleAfter = asString(data.stale_after)
  if (staleAfter) {
    const instant = new Date(staleAfter).getTime()
    if (!Number.isNaN(instant)) return Date.now() >= instant
  }
  return data.stale === true || String(data.stale).toLowerCase() === 'true'
}

function deriveGenerated(data) {
  const generatedField = data.generated
  if (generatedField && typeof generatedField === 'object') return asString(generatedField.by)
  return asString(generatedField)
}

function parseFrontmatter(markdown) {
  const match = markdown.match(/^---\s*\r?\n([\s\S]*?)\r?\n---\s*\r?\n?([\s\S]*)$/)
  if (!match) return { frontmatter: {}, body: markdown.trim() }

  const [, frontmatterText, bodyText] = match
  try {
    const parsed = load(frontmatterText) ?? {}
    return {
      frontmatter: parsed && typeof parsed === 'object' ? parsed : {},
      body: bodyText.trim(),
    }
  } catch {
    return { frontmatter: {}, body: bodyText.trim() }
  }
}

function normalizeConcept(fileName, data, index) {
  const fallbackId = fileName.replace(/\.md$/i, '')
  const id = asString(data.id) ?? fallbackId
  const title = asString(data.title) ?? id.split('/').pop() ?? fallbackId
  const type = asString(data.type) ?? asString(data.kind) ?? DEFAULT_TYPE
  const description = asString(data.description) ?? DEFAULT_DESCRIPTION
  const tags = asStringArray(data.tags)
  const status = asString(data.status) ?? DEFAULT_STATUS
  const trust = deriveTrust(data)
  const stale = deriveStale(data)
  const generated = deriveGenerated(data)
  const resource = asString(data.resource)
  const links = asStringArray(data.links)
  const body = asString(data.body) ?? ''

  return {
    id,
    title,
    type,
    description,
    tags,
    status,
    trust,
    stale,
    generated,
    resource,
    links,
    body,
    x: 15 + ((index * 29) % 75),
    y: 20 + ((index * 47) % 65),
  }
}

export function parseMarkdownConcept(fileName, markdown, index = 0) {
  const { frontmatter, body } = parseFrontmatter(markdown)
  const markdownLinks = Array.from(body.matchAll(/\]\(([^)#]+\.md)(?:#[^)]+)?\)/gi), (match) => match[1])
  return normalizeConcept(fileName, { ...frontmatter, links: [...asStringArray(frontmatter.links), ...markdownLinks], body }, index)
}

export const DEFAULT_IGNORED_FILES = ['index.md', 'log.md', 'readme.md', 'agents.md']

function baseName(fileName) {
  return fileName.split('/').pop()?.toLowerCase() ?? fileName.toLowerCase()
}

export async function parseBundleFiles(files, extraIgnoredFiles = []) {
  const ignored = new Set([...DEFAULT_IGNORED_FILES, ...extraIgnoredFiles.map((name) => name.trim().toLowerCase()).filter(Boolean)])
  const bundleFiles = Array.from(files)
    .filter((file) => baseName(file.name).endsWith('.md') && !ignored.has(baseName(file.name)))

  const parsed = await Promise.all(
    bundleFiles.map(async (file, index) => {
      const text = await file.text()
      return parseMarkdownConcept(file.name, text, index)
    }),
  )

  return parsed.filter((concept) => concept.id && concept.title)
}
