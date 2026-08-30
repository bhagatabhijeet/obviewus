import { load } from 'js-yaml'

export type ParsedConcept = {
  id: string
  title: string
  type: string
  description: string
  tags: string[]
  status: string
  trust: string
  stale: boolean
  generated?: string
  resource?: string
  links: string[]
  body: string
  x: number
  y: number
}

const DEFAULT_TYPE = 'Concept'
const DEFAULT_STATUS = 'stable'
const DEFAULT_TRUST = 'unverified'
const DEFAULT_DESCRIPTION = 'Imported OKF concept'

function asString(value: unknown): string | undefined {
  if (typeof value === 'string') return value.trim()
  if (typeof value === 'number' || typeof value === 'boolean') return String(value)
  return undefined
}

function asStringArray(value: unknown): string[] {
  if (Array.isArray(value)) return value.map((item) => String(item).trim()).filter(Boolean)
  if (typeof value === 'string') return value.split(',').map((item) => item.trim()).filter(Boolean)
  return []
}

function parseFrontmatter(markdown: string): { frontmatter: Record<string, unknown>; body: string } {
  const match = markdown.match(/^---\s*\r?\n([\s\S]*?)\r?\n---\s*\r?\n?([\s\S]*)$/)
  if (!match) return { frontmatter: {}, body: markdown.trim() }

  const [, frontmatterText, bodyText] = match
  try {
    const parsed = load(frontmatterText) ?? {}
    return {
      frontmatter: parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {},
      body: bodyText.trim(),
    }
  } catch {
    return { frontmatter: {}, body: bodyText.trim() }
  }
}

function normalizeConcept(fileName: string, data: Record<string, unknown>, index: number): ParsedConcept {
  const fallbackId = fileName.replace(/\.md$/i, '')
  const id = asString(data.id) ?? fallbackId
  const title = asString(data.title) ?? id.split('/').pop() ?? fallbackId
  const type = asString(data.type) ?? asString(data.kind) ?? DEFAULT_TYPE
  const description = asString(data.description) ?? DEFAULT_DESCRIPTION
  const tags = asStringArray(data.tags)
  const status = asString(data.status) ?? DEFAULT_STATUS
  const trust = asString(data.trust) ?? DEFAULT_TRUST
  const stale = data.stale === true || String(data.stale).toLowerCase() === 'true'
  const generated = asString(data.generated)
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

export function parseMarkdownConcept(fileName: string, markdown: string, index = 0): ParsedConcept {
  const { frontmatter, body } = parseFrontmatter(markdown)
  const markdownLinks = Array.from(body.matchAll(/\]\(([^)#]+\.md)(?:#[^)]+)?\)/gi), (match) => match[1])
  return normalizeConcept(fileName, { ...frontmatter, links: [...asStringArray(frontmatter.links), ...markdownLinks], body }, index)
}

export const DEFAULT_IGNORED_FILES = ['index.md', 'log.md', 'readme.md', 'agents.md']

export async function parseBundleFiles(files: FileList | File[], extraIgnoredFiles: string[] = []): Promise<ParsedConcept[]> {
  const ignored = new Set([...DEFAULT_IGNORED_FILES, ...extraIgnoredFiles.map((name) => name.trim().toLowerCase()).filter(Boolean)])
  const bundleFiles = Array.from(files)
    .filter((file) => file.name.toLowerCase().endsWith('.md') && !ignored.has(file.name.toLowerCase()))

  const parsed = await Promise.all(
    bundleFiles.map(async (file, index) => {
      const text = await file.text()
      return parseMarkdownConcept(file.name, text, index)
    }),
  )

  return parsed.filter((concept) => concept.id && concept.title)
}
