import { useEffect, useMemo, useRef, useState } from 'react'
import { Accessibility, BookOpen, ChevronDown, CircleHelp, ExternalLink, FileUp, Filter, GitBranch as Github, LayoutGrid, List, Maximize, Network, PanelRight, Search, Settings2, BrainCircuit as Sparkles, X } from 'lucide-react'
import { parseBundleFiles } from './kb-parser'
import './App.css'
import { ChooseBundleFolder, GetConfig, SaveConfig, SpeakText } from '../wailsjs/go/main/App'
import { main } from '../wailsjs/go/models'

declare module 'react' {
  interface InputHTMLAttributes<T> {
    webkitdirectory?: string
    directory?: string
  }
}

type Concept = { id: string; title: string; type: string; description: string; tags: string[]; status: string; trust: string; stale: boolean; generated?: string; resource?: string; links?: string[]; body: string; x: number; y: number }
const sampleConcepts: Concept[] = [] /*
  { id: 'datasets/commerce', title: 'Commerce warehouse', type: 'Dataset', description: 'Canonical commerce data products for analytics and reporting.', tags: ['commerce', 'warehouse'], status: 'stable', trust: 'human-reviewed', stale: false, generated: 'catalog-agent / 2.4', body: 'The shared commerce warehouse contains curated orders, customers, and product facts.', x: 50, y: 50 },
  { id: 'tables/orders', title: 'Orders', type: 'Table', description: 'One row per completed customer order across all channels.', tags: ['revenue', 'core'], status: 'stable', trust: 'human-reviewed', stale: false, generated: 'catalog-agent / 2.4', resource: 'bigquery://commerce.orders', body: '# Schema\n\nOrder facts used by revenue reporting and customer analytics.', x: 28, y: 23 },
  { id: 'tables/customers', title: 'Customers', type: 'Table', description: 'Customer identity and lifecycle attributes.', tags: ['identity', 'core'], status: 'stable', trust: 'machine-confirmed', stale: false, generated: 'pipeline / nightly', resource: 'bigquery://commerce.customers', body: '# Schema\n\nCustomer dimensions keyed by `customer_id`.', x: 72, y: 23 },
  { id: 'metrics/revenue', title: 'Net revenue', type: 'Metric', description: 'Recognized revenue for a fiscal period, net of refunds.', tags: ['finance', 'kpi'], status: 'stable', trust: 'human-reviewed', stale: false, generated: 'finance-agent / 1.8', body: '# Definition\n\nNet revenue is the sum of completed orders minus refunds.', x: 20, y: 73 },
  { id: 'metrics/retention', title: 'Customer retention', type: 'Metric', description: 'The share of customers who return within 90 days.', tags: ['growth', 'kpi'], status: 'draft', trust: 'unverified', stale: false, generated: 'analyst / draft', body: '# Definition\n\nA cohort metric for measuring repeat customer behavior.', x: 50, y: 86 },
  { id: 'playbooks/monthly-close', title: 'Monthly close', type: 'Playbook', description: 'Checklist for validating the monthly commerce close.', tags: ['finance', 'operations'], status: 'stable', trust: 'machine-confirmed', stale: false, generated: 'process:finance-close', body: '# Steps\n\n1. Validate order completeness.\n2. Reconcile refunds.\n3. Publish revenue.', x: 80, y: 73 },
  { id: 'references/refund-policy', title: 'Refund policy', type: 'Reference', description: 'Policy defining when a refund reduces recognized revenue.', tags: ['finance', 'policy'], status: 'stable', trust: 'human-reviewed', stale: false, generated: 'human:finance-team', body: '# Policy\n\nRefunds are recognized in the period they are approved.', x: 12, y: 48 },
  { id: 'computations/revenue', title: 'Revenue computation', type: 'Attested Computation', description: 'Sanctioned SQL for computing net revenue.', tags: ['sql', 'attestation'], status: 'stable', trust: 'human-reviewed', stale: true, generated: 'revenue-agent / 3.1', body: '# Computation\n\n```sql\nSELECT SUM(total) FROM orders\n```', x: 88, y: 48 },
*/
const sampleLinks: string[][] = []
const typeColors: Record<string, string> = { Dataset: '#f06b42', Table: '#4f8cff', Metric: '#d99a2b', Playbook: '#2caa88', Reference: '#a267d8', 'Attested Computation': '#e05b82', 'js-basics': '#2fa1ad', operators: '#c9a13b' }
const defaultElevenLabsVoiceIdHint = '21m00Tcm4TlvDq8ikWAM (Rachel, used if left blank)'

function getGraphLinks(concepts: Concept[]): string[][] {
  if (concepts === sampleConcepts) return sampleLinks
  return concepts.flatMap((concept) => (concept.links ?? []).map((link) => {
    const targetName = link.split('/').pop()?.replace(/\.md$/i, '')
    const target = concepts.find((candidate) => candidate.id.split('/').pop() === targetName)
    return target ? [concept.id, target.id] : []
  }).filter((edge) => edge.length === 2))
}

function parseIgnoredFileNames(raw: string): string[] {
  return raw.split(',').map((name) => name.trim()).filter(Boolean)
}

async function loadIgnoredFileNames(): Promise<string[]> {
  const config = await GetConfig().catch(() => null)
  return parseIgnoredFileNames(config?.ignoredFiles ?? '')
}

async function parseBundle(files: FileList, ignoredFiles: string[]): Promise<Concept[]> {
  const imported = await parseBundleFiles(files, ignoredFiles)
  return imported
}

async function readDirectoryFiles(directoryHandle: FileSystemDirectoryHandle): Promise<File[]> {
  const files: File[] = []

  async function walk(handle: FileSystemDirectoryHandle) {
    for await (const entry of handle.values()) {
      if (entry.kind === 'file') {
        files.push(await entry.getFile())
      } else if (entry.kind === 'directory') {
        await walk(entry)
      }
    }
  }

  await walk(directoryHandle)
  return files
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;')
}

function renderMarkdownPreview(markdown: string): string {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n')
  const result: string[] = []
  let inCode = false
  let codeBuffer: string[] = []

  const flushCode = () => {
    if (!inCode) return
    result.push(`<pre class="md-code-block">${escapeHtml(codeBuffer.join('\n'))}</pre>`)
    codeBuffer = []
    inCode = false
  }

  for (const rawLine of lines) {
    const trimmed = rawLine.trim()
    if (trimmed.startsWith('```')) {
      if (inCode) {
        flushCode()
      } else {
        inCode = true
        codeBuffer = []
      }
      continue
    }

    if (inCode) {
      codeBuffer.push(rawLine)
      continue
    }

    if (/^#{1,3}\s+/.test(rawLine)) {
      const level = rawLine.match(/^#+/)?.[0].length ?? 1
      const text = rawLine.replace(/^#+\s*/, '')
      result.push(`<h${level}>${text}</h${level}>`)
      continue
    }

    if (/^[-*]\s+/.test(rawLine)) {
      result.push(`<li>${rawLine.replace(/^[-*]\s+/, '')}</li>`)
      continue
    }

    if (!trimmed) {
      if (result.length && result[result.length - 1] !== '<p></p>') {
        result.push('<p></p>')
      }
      continue
    }

    result.push(`<p>${rawLine.replace(/`([^`]+)`/g, '<code>$1</code>')}</p>`)
  }

  flushCode()

  return result.join('')
    .replace(/<p><\/p>/g, '')
    .replace(/<li>(.*?)<\/li>/g, '<ul><li>$1</li></ul>')
    .replace(/<p>\s*<ul>/g, '<ul>')
    .replace(/<\/ul>\s*<\/p>/g, '</ul>')
}

function useMovableNodes(setConcepts: React.Dispatch<React.SetStateAction<Concept[]>>, view: 'graph' | 'list') {
  useEffect(() => {
    const canvas = document.querySelector<HTMLElement>('.graph-canvas'); if (!canvas) return
    let activeTitle: string | null = null
    const move = (event: PointerEvent) => { if (!activeTitle) return; const rect = canvas.getBoundingClientRect(); const x = Math.max(5, Math.min(95, ((event.clientX - rect.left) / rect.width) * 100)); const y = Math.max(8, Math.min(92, ((event.clientY - rect.top) / rect.height) * 100)); setConcepts((items) => items.map((item) => item.title === activeTitle ? { ...item, x, y } : item)) }
    const start = (event: PointerEvent) => { const node = (event.target as HTMLElement).closest<HTMLButtonElement>('.graph-node'); if (!node) return; activeTitle = node.querySelector('.node-label')?.textContent ?? null; node.classList.add('dragging') }
    const end = () => { canvas.querySelector('.dragging')?.classList.remove('dragging'); activeTitle = null }
    canvas.addEventListener('pointerdown', start); canvas.addEventListener('pointermove', move); canvas.addEventListener('pointerup', end); canvas.addEventListener('pointercancel', end)
    return () => { canvas.removeEventListener('pointerdown', start); canvas.removeEventListener('pointermove', move); canvas.removeEventListener('pointerup', end); canvas.removeEventListener('pointercancel', end) }
  }, [setConcepts, view])
}

function useGraphViewport(view: 'graph' | 'list', layoutResetKey: number) {
  useEffect(() => {
    const canvas = document.querySelector<HTMLElement>('.graph-canvas'); if (!canvas || view !== 'graph') return
    let panX = 0; let panY = 0; let zoom = 1; let startX = 0; let startY = 0; let active = false
    const render = () => { canvas.style.setProperty('--pan-x', `${panX}px`); canvas.style.setProperty('--pan-y', `${panY}px`); canvas.style.setProperty('--zoom', String(zoom)); const label = canvas.querySelector<HTMLElement>('.zoom-controls span'); if (label) label.textContent = `${Math.round(zoom * 100)}%` }
    const start = (event: PointerEvent) => { const target = event.target as HTMLElement; if (target.closest('.graph-node, .zoom-controls, .graph-legend, .canvas-label')) return; active = true; startX = event.clientX - panX; startY = event.clientY - panY; canvas.classList.add('panning'); canvas.setPointerCapture(event.pointerId) }
    const move = (event: PointerEvent) => { if (!active) return; panX = event.clientX - startX; panY = event.clientY - startY; render() }
    const end = (event: PointerEvent) => { if (!active) return; active = false; canvas.classList.remove('panning'); if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId) }
    const wheel = (event: WheelEvent) => { event.preventDefault(); zoom = Math.max(.5, Math.min(2, zoom + (event.deltaY < 0 ? .1 : -.1))); render() }
    const zoomButtons = Array.from(canvas.querySelectorAll<HTMLButtonElement>('.zoom-controls button')); const changeZoom = (event: Event) => { const index = zoomButtons.indexOf(event.currentTarget as HTMLButtonElement); zoom = index === 0 ? Math.min(2, zoom + .1) : index === 1 ? Math.max(.5, zoom - .1) : 1; if (index === 2) { panX = 0; panY = 0 }; render() }
    canvas.addEventListener('pointerdown', start); canvas.addEventListener('pointermove', move); canvas.addEventListener('pointerup', end); canvas.addEventListener('pointercancel', end); canvas.addEventListener('wheel', wheel, { passive: false }); zoomButtons.forEach((button) => button.addEventListener('click', changeZoom)); render()
    return () => { canvas.removeEventListener('pointerdown', start); canvas.removeEventListener('pointermove', move); canvas.removeEventListener('pointerup', end); canvas.removeEventListener('pointercancel', end); canvas.removeEventListener('wheel', wheel); zoomButtons.forEach((button) => button.removeEventListener('click', changeZoom)) }
  }, [view, layoutResetKey])
}

function useBundleIdentity(bundleName: string) {
  useEffect(() => {
    const bundleLabel = document.querySelector<HTMLElement>('.workspace-select strong')
    const bundleEyebrow = document.querySelector<HTMLElement>('.workspace-select .eyebrow')
    const breadcrumb = document.querySelector<HTMLElement>('.bundle-name')
    const profileName = document.querySelector<HTMLElement>('.profile strong')
    const profileContext = document.querySelector<HTMLElement>('.profile small')
    if (bundleLabel) bundleLabel.textContent = bundleName
    if (bundleEyebrow) bundleEyebrow.textContent = 'BUNDLE FOLDER'
    if (breadcrumb) breadcrumb.textContent = bundleName.toUpperCase()
    if (profileName) profileName.textContent = 'Workspace owner'
    if (profileContext) profileContext.textContent = 'Local viewer'
  }, [bundleName])
}

function useAppFooter() {
  useEffect(() => {
    document.querySelector('.profile')?.remove()
    const footer = document.createElement('footer')
    footer.className = 'app-footer'
    footer.append(`obviewus v${__APP_VERSION__} · made with `)
    const heart = document.createElement('span')
    heart.className = 'footer-heart'
    heart.textContent = '♥'
    footer.append(heart, ' by Abhijeet Bhagat')
    document.body.appendChild(footer)
    return () => footer.remove()
  }, [])
}

async function loadGitHubBundle(repositoryUrl: string): Promise<{ name: string; files: File[] }> {
  const parsedUrl = new URL(repositoryUrl)
  const [owner, repository] = parsedUrl.pathname.split('/').filter(Boolean)
  if (!owner || !repository) throw new Error('Use a GitHub repository URL such as https://github.com/owner/repository')
  const repositoryName = repository.replace(/\.git$/i, '')
  const repositoryResponse = await fetch(`https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repositoryName)}`, { headers: { Accept: 'application/vnd.github+json' } })
  if (!repositoryResponse.ok) throw new Error('The repository is unavailable or requires authentication.')
  const branch = (await repositoryResponse.json() as { default_branch?: string }).default_branch ?? 'main'
  const apiResponse = await fetch(`https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repositoryName)}/git/trees/${encodeURIComponent(branch)}?recursive=1`, { headers: { Accept: 'application/vnd.github+json' } })
  if (!apiResponse.ok) throw new Error('The repository is unavailable or requires authentication.')
  const tree = (await apiResponse.json() as { tree?: Array<{ path: string; type: string }> }).tree ?? []
  const markdownPaths = tree.filter((entry) => entry.type === 'blob' && entry.path.toLowerCase().endsWith('.md')).map((entry) => entry.path)
  const files = await Promise.all(markdownPaths.map(async (path) => { const response = await fetch(`https://raw.githubusercontent.com/${owner}/${repositoryName}/${encodeURIComponent(branch)}/${path}`); if (!response.ok) throw new Error(`Unable to read ${path} from GitHub.`); return new File([await response.text()], path, { type: 'text/markdown' }) }))
  return { name: `${owner}/${repositoryName}`, files }
}

function showViewerMessage(message: string) {
  document.querySelector('.viewer-message')?.remove()
  const notice = document.createElement('div')
  notice.className = 'viewer-message'
  notice.textContent = message
  document.body.appendChild(notice)
  window.setTimeout(() => notice.remove(), 5000)
}

function useReloadControl(onReload: () => Promise<void>) {
  useEffect(() => {
    const actions = document.querySelector<HTMLElement>('.top-actions')
    if (!actions || actions.querySelector('.reload-button')) return
    const button = document.createElement('button')
    button.className = 'icon-button reload-button'
    button.title = 'Reload graph'
    button.setAttribute('aria-label', 'Reload graph')
    button.textContent = '↻'
    button.addEventListener('click', onReload)
    actions.prepend(button)
    return () => button.remove()
  }, [onReload])
}

function useExternalLinks(onOpenRepository: (url: string) => void) {
  useEffect(() => {
    const githubButton = document.querySelector<HTMLButtonElement>('.icon-button[title="GitHub"]')
    if (!githubButton) return
    githubButton.classList.add('github-bundle-button')
    const buttonLabel = document.createElement('span')
    buttonLabel.textContent = 'Open bundle on GitHub'
    githubButton.appendChild(buttonLabel)
    const submitRepositoryUrl = (value: string, close: () => void) => {
      const repositoryUrl = value.trim()
      if (!repositoryUrl) return
      try {
        const parsedUrl = new URL(repositoryUrl)
        if (parsedUrl.protocol !== 'https:' || !['github.com', 'www.github.com'].includes(parsedUrl.hostname)) throw new Error('Invalid GitHub URL')
        localStorage.setItem('obviewus.githubBundleUrl', parsedUrl.toString())
        close()
        onOpenRepository(parsedUrl.toString())
      } catch {
        showViewerMessage('Please enter a valid public GitHub repository URL.')
      }
    }
    const openRepository = () => {
      document.querySelector('.github-url-overlay')?.remove()
      const savedUrl = localStorage.getItem('obviewus.githubBundleUrl') ?? ''
      const overlay = document.createElement('div'); overlay.className = 'document-overlay github-url-overlay'
      overlay.innerHTML = `<article class="document-modal preferences-modal"><button class="document-close" aria-label="Close">×</button><div class="document-head"><div><span class="type-label">GITHUB</span><h2>Open bundle on GitHub</h2></div></div><label class="preferences-field">Repository URL<input type="text" class="github-url-input" placeholder="https://github.com/owner/repository" /></label><div class="preferences-actions"><button class="preferences-save">Open</button></div></article>`
      document.body.appendChild(overlay)
      const input = overlay.querySelector<HTMLInputElement>('.github-url-input')!
      input.value = savedUrl
      const close = () => overlay.remove()
      overlay.addEventListener('click', (event) => { if (event.target === overlay || (event.target as HTMLElement).closest('.document-close')) close() })
      const submit = () => submitRepositoryUrl(input.value, close)
      overlay.querySelector('.preferences-save')?.addEventListener('click', submit)
      input.addEventListener('keydown', (event) => { if (event.key === 'Enter') submit() })
      input.focus()
    }
    githubButton.addEventListener('click', openRepository)
    return () => { githubButton.removeEventListener('click', openRepository); buttonLabel.remove(); githubButton.classList.remove('github-bundle-button') }
  }, [onOpenRepository])
}

function useDocumentActions(concepts: Concept[], bundleName: string) {
  useEffect(() => {
    const openButton = document.querySelector<HTMLButtonElement>('.open-doc'); if (!openButton) return
    const bundleLabel = document.querySelector<HTMLElement>('.workspace-select strong'); const bundleEyebrow = document.querySelector<HTMLElement>('.workspace-select .eyebrow'); const breadcrumb = document.querySelector<HTMLElement>('.bundle-name'); if (bundleLabel) bundleLabel.textContent = bundleName; if (bundleEyebrow) bundleEyebrow.textContent = 'BUNDLE FOLDER'; if (breadcrumb) breadcrumb.textContent = bundleName.toUpperCase()
    const openDocument = () => { const title = document.querySelector('.detail-title h2')?.textContent ?? 'Concept document'; const type = document.querySelector('.type-label')?.textContent ?? 'CONCEPT'; const body = concepts.find((concept) => concept.title === title)?.body ?? 'No markdown body available.'; const overlay = document.createElement('div'); overlay.className = 'document-overlay'; overlay.innerHTML = `<article class="document-modal"><button class="document-close" aria-label="Close document">×</button><div class="document-head"><div><span class="type-label">${type}</span><h2>${title}</h2></div><div class="document-tabs"><button class="document-tab active" data-view="source">Markdown</button><button class="document-tab" data-view="preview">Preview</button></div></div><div class="document-panel"><pre class="document-source">${escapeHtml(body)}</pre><div class="document-preview hidden">${renderMarkdownPreview(body)}</div></div></article>`; document.body.appendChild(overlay); const close = () => overlay.remove(); const tabButtons = Array.from(overlay.querySelectorAll<HTMLButtonElement>('.document-tab')); const sourcePanel = overlay.querySelector<HTMLElement>('.document-source'); const previewPanel = overlay.querySelector<HTMLElement>('.document-preview'); tabButtons.forEach((tab) => tab.addEventListener('click', () => { const view = tab.dataset.view ?? 'source'; tabButtons.forEach((button) => button.classList.toggle('active', button === tab)); if (sourcePanel) sourcePanel.classList.toggle('hidden', view !== 'source'); if (previewPanel) previewPanel.classList.toggle('hidden', view !== 'preview'); })); overlay.addEventListener('click', (event) => { if (event.target === overlay || (event.target as HTMLElement).closest('.document-close')) close() }) }
    openButton.addEventListener('click', openDocument)
    return () => { openButton.removeEventListener('click', openDocument) }
  }, [concepts, bundleName])
}

function prepareSpeechPreview(preview: HTMLElement): { text: string; words: HTMLElement[] } {
  const readable = preview.cloneNode(true) as HTMLElement
  readable.querySelectorAll('pre').forEach((code) => code.remove())
  const text = readable.textContent?.replace(/\s+/g, ' ').trim() ?? ''
  const words: HTMLElement[] = []
  const walker = document.createTreeWalker(preview, NodeFilter.SHOW_TEXT)
  const textNodes: Text[] = []
  let node: Node | null
  while ((node = walker.nextNode())) textNodes.push(node as Text)
  textNodes.forEach((textNode) => {
    if (textNode.parentElement?.closest('pre')) return
    const value = textNode.textContent ?? ''; const fragment = document.createDocumentFragment(); let cursor = 0; const pattern = /\S+/g; let match: RegExpExecArray | null
    while ((match = pattern.exec(value))) { if (match.index > cursor) fragment.append(value.slice(cursor, match.index)); const word = document.createElement('span'); word.className = 'speech-word'; word.dataset.wordIndex = String(words.length); word.textContent = match[0]; words.push(word); fragment.append(word); cursor = match.index + match[0].length }
    if (cursor < value.length) fragment.append(value.slice(cursor)); textNode.replaceWith(fragment)
  })
  return { text, words }
}

function buildWordStartTimes(text: string, alignment: main.SpeechAlignment): number[] {
  const starts = alignment.characterStartTimesSeconds; const lastStart = starts[starts.length - 1] ?? 0
  const timings: number[] = []; const pattern = /\S+/g; let match: RegExpExecArray | null
  while ((match = pattern.exec(text))) timings.push(starts[match.index] ?? lastStart)
  return timings
}

function useSpeechControls() {
  useEffect(() => {
    const observer = new MutationObserver(() => {
      document.querySelectorAll<HTMLElement>('.document-overlay:not([data-speech-ready])').forEach((overlay) => {
        overlay.dataset.speechReady = 'true'
        const head = overlay.querySelector<HTMLElement>('.document-head'); const tabs = overlay.querySelector<HTMLElement>('.document-tabs'); if (!head || !tabs) return
        const icon = document.createElement('span'); icon.className = 'speaking-icon'; icon.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="6" r="3"/><path d="M4 20c.4-3.4 2.1-5 5-5s4.6 1.6 5 5M16 8l2 2 3-3"/></svg>'; const button = document.createElement('button'); button.className = 'listen-button'; button.append(icon, 'Read aloud'); button.title = 'Read this document aloud'; head.insertBefore(button, tabs)
        let activeUtterance: SpeechSynthesisUtterance | null = null
        let activeAudio: HTMLAudioElement | null = null
        const resetIcon = () => { icon.classList.remove('speaking'); button.lastChild!.textContent = 'Read aloud' }
        const speakWithElevenLabs = async (prepared: { text: string; words: HTMLElement[] }) => {
          const result = await SpeakText(prepared.text)
          const audio = new Audio(`data:audio/mpeg;base64,${result.audioBase64}`)
          activeAudio = audio
          const wordStarts = buildWordStartTimes(prepared.text, result.alignment)
          let wordCursor = 0
          audio.ontimeupdate = () => { const time = audio.currentTime; while (wordCursor + 1 < wordStarts.length && wordStarts[wordCursor + 1] <= time) wordCursor++; prepared.words.forEach((word) => word.classList.remove('active')); const word = prepared.words[wordCursor]; if (word) { word.classList.add('active'); word.scrollIntoView({ behavior: 'smooth', block: 'center' }) } }
          audio.onended = () => { activeAudio = null; resetIcon(); prepared.words.forEach((word) => word.classList.remove('active')) }
          audio.onerror = () => { activeAudio = null; resetIcon(); showViewerMessage('ElevenLabs playback failed.') }
          await audio.play()
          icon.classList.add('speaking'); button.lastChild!.textContent = 'Pause'
        }
        const speakWithBrowserVoice = (prepared: { text: string; words: HTMLElement[] }) => {
          if (!('speechSynthesis' in window)) { showViewerMessage('Text-to-speech is not available on this device.'); return }
          const text = prepared.text
          activeUtterance = new SpeechSynthesisUtterance(text); activeUtterance.rate = 0.86; activeUtterance.pitch = 1.03; activeUtterance.voice = window.speechSynthesis.getVoices().find((voice) => /Microsoft.*(Natural|Online)|Google US English|Samantha|Daniel/i.test(voice.name) && voice.lang.startsWith('en')) ?? window.speechSynthesis.getVoices().find((voice) => voice.lang.startsWith('en')) ?? null
          activeUtterance.onboundary = (event) => { const wordIndex = (text.slice(0, event.charIndex).match(/\S+/g)?.length ?? 1) - 1; prepared.words.forEach((word) => word.classList.remove('active')); const word = prepared.words[wordIndex]; if (word) { word.classList.add('active'); word.scrollIntoView({ behavior: 'smooth', block: 'center' }) } }
          activeUtterance.onend = () => { activeUtterance = null; resetIcon() }; activeUtterance.onerror = activeUtterance.onend
          window.speechSynthesis.cancel(); window.speechSynthesis.speak(activeUtterance); icon.classList.add('speaking'); button.lastChild!.textContent = 'Pause'
        }
        button.addEventListener('click', async () => {
          if (activeAudio) { if (!activeAudio.paused) { activeAudio.pause(); icon.classList.remove('speaking'); button.lastChild!.textContent = 'Resume' } else { await activeAudio.play(); icon.classList.add('speaking'); button.lastChild!.textContent = 'Pause' }; return }
          if (window.speechSynthesis?.speaking && !window.speechSynthesis.paused && activeUtterance) { window.speechSynthesis.pause(); icon.classList.remove('speaking'); button.lastChild!.textContent = 'Resume'; return }
          if (window.speechSynthesis?.paused && activeUtterance) { window.speechSynthesis.resume(); icon.classList.add('speaking'); button.lastChild!.textContent = 'Pause'; return }
          const preview = overlay.querySelector<HTMLElement>('.document-preview'); if (!preview) return
          tabs.querySelector<HTMLButtonElement>('[data-view="preview"]')?.click()
          const prepared = prepareSpeechPreview(preview); if (!prepared.text) return
          const config = await GetConfig().catch(() => null)
          if (config?.elevenLabsApiKey) {
            try { await speakWithElevenLabs(prepared); return } catch (error) { showViewerMessage(error instanceof Error ? error.message : 'ElevenLabs voice failed, check your API key in Preferences.'); resetIcon() }
            return
          }
          speakWithBrowserVoice(prepared)
        })
        overlay.querySelector('.document-close')?.addEventListener('click', () => { activeUtterance = null; window.speechSynthesis?.cancel(); activeAudio?.pause(); activeAudio = null; resetIcon() })
      })
    })
    observer.observe(document.body, { childList: true, subtree: true })
    return () => { observer.disconnect(); window.speechSynthesis?.cancel() }
  }, [])
}

function usePreferencesPanel() {
  useEffect(() => {
    const button = Array.from(document.querySelectorAll<HTMLButtonElement>('.nav-item')).find((item) => item.textContent?.includes('Preferences'))
    if (!button) return
    const openPreferences = async () => {
      document.querySelector('.preferences-overlay')?.remove()
      const config = await GetConfig().catch(() => null)
      const overlay = document.createElement('div'); overlay.className = 'document-overlay preferences-overlay'
      overlay.innerHTML = `<article class="document-modal preferences-modal"><button class="document-close" aria-label="Close preferences">×</button><div class="document-head"><div><span class="type-label">SETTINGS</span><h2>Preferences</h2></div></div><label class="preferences-field">ElevenLabs API key<input type="password" class="preferences-key" placeholder="sk_..." autocomplete="off" /></label><label class="preferences-field">ElevenLabs voice ID<input type="text" class="preferences-voice" placeholder="${defaultElevenLabsVoiceIdHint}" /></label><label class="preferences-field">Files to ignore when importing a bundle<input type="text" class="preferences-ignored" placeholder="notes.md, draft.md" /></label><p class="preferences-hint">Leave the API key blank to use your browser's built-in voice for Read aloud. Your key stays on this device and is only sent to ElevenLabs. index.md, log.md, readme.md, and agents.md are always ignored; list any other filenames to skip, separated by commas.</p><div class="preferences-actions"><button class="preferences-save">Save</button></div></article>`
      document.body.appendChild(overlay)
      const keyInput = overlay.querySelector<HTMLInputElement>('.preferences-key')!; const voiceInput = overlay.querySelector<HTMLInputElement>('.preferences-voice')!; const ignoredInput = overlay.querySelector<HTMLInputElement>('.preferences-ignored')!
      keyInput.value = config?.elevenLabsApiKey ?? ''; voiceInput.value = config?.elevenLabsVoiceId ?? ''; ignoredInput.value = config?.ignoredFiles ?? ''
      const close = () => overlay.remove()
      overlay.addEventListener('click', (event) => { if (event.target === overlay || (event.target as HTMLElement).closest('.document-close')) close() })
      overlay.querySelector('.preferences-save')?.addEventListener('click', async () => {
        try { await SaveConfig({ elevenLabsApiKey: keyInput.value.trim(), elevenLabsVoiceId: voiceInput.value.trim(), ignoredFiles: ignoredInput.value.trim() }); showViewerMessage('Preferences saved.'); close() } catch (error) { showViewerMessage(error instanceof Error ? error.message : 'Unable to save preferences.') }
      })
    }
    button.addEventListener('click', openPreferences)
    return () => button.removeEventListener('click', openPreferences)
  }, [])
}

function App() {
  const [selectedId, setSelectedId] = useState<string | null>(null); const [query, setQuery] = useState(''); const [activeType, setActiveType] = useState('All types'); const [view, setView] = useState<'graph' | 'list'>('graph'); const [showDetails, setShowDetails] = useState(true); const [concepts, setConcepts] = useState<Concept[]>([]); const [bundleName, setBundleName] = useState('No bundle selected'); const [layoutResetKey, setLayoutResetKey] = useState(0); const fileInput = useRef<HTMLInputElement>(null); const currentBundleFiles = useRef<File[]>([])
  const rearrangeGraph = () => {
    setConcepts((items) => {
      const count = items.length
      if (count === 0) return items
      const cols = Math.max(1, Math.ceil(Math.sqrt(count)))
      const rows = Math.max(1, Math.ceil(count / cols))
      return items.map((item, index) => {
        const col = index % cols; const row = Math.floor(index / cols)
        const x = cols > 1 ? 10 + (col / (cols - 1)) * 80 : 50
        const y = rows > 1 ? 15 + (row / (rows - 1)) * 70 : 50
        return { ...item, x, y }
      })
    })
    setLayoutResetKey((key) => key + 1)
  }
  const triggerBundleImport = async () => {
    if ('go' in window) {
      const selection = await ChooseBundleFolder()
      if (selection?.files?.length) {
        const files = selection.files.map((file: { path: string; content: string }) => new File([file.content], file.path, { type: 'text/markdown' }))
        const imported = await parseBundleFiles(files, await loadIgnoredFileNames())
        setBundleName(selection.name)
        if (imported.length > 0) {
          setConcepts(imported)
          setSelectedId(imported[0].id)
          setActiveType('All types')
          setQuery('')
        }
        return
      }
      return
    }

    if ('showDirectoryPicker' in window && window.isSecureContext) {
      try {
        const directoryHandle = await (window as typeof window & { showDirectoryPicker?: (options?: { mode?: 'read' | 'readwrite' }) => Promise<FileSystemDirectoryHandle> }).showDirectoryPicker?.({ mode: 'read' })
        if (!directoryHandle) {
          fileInput.current?.click()
          return
        }

        setBundleName(directoryHandle.name)
        const files = await readDirectoryFiles(directoryHandle); currentBundleFiles.current = files
        if (files.length === 0) {
          return
        }

        const imported = await parseBundleFiles(files, await loadIgnoredFileNames())
        if (imported.length > 0) {
          setConcepts(imported)
          setSelectedId(imported[0].id)
          setActiveType('All types')
          setQuery('')
        }
        return
      } catch (error) {
        const exception = error as DOMException
        if (exception?.name !== 'AbortError') {
          console.error('Directory picker failed', error)
        }
      }
    }

    fileInput.current?.click()
  }
  const handleBundleImport = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files
    if (!files || files.length === 0) return
    try {
      const firstPath = files[0].webkitRelativePath
      if (firstPath) setBundleName(firstPath.split('/')[0])
      currentBundleFiles.current = Array.from(files)
      const imported = await parseBundle(files, await loadIgnoredFileNames())
      if (imported.length > 0) {
        setConcepts(imported)
        setSelectedId(imported[0].id)
        setActiveType('All types')
        setQuery('')
      }
    } finally {
      event.target.value = ''
    }
  }
  const openGitHubBundle = async (repositoryUrl: string) => { try { const bundle = await loadGitHubBundle(repositoryUrl); currentBundleFiles.current = bundle.files; const imported = await parseBundleFiles(bundle.files, await loadIgnoredFileNames()); if (!imported.length) throw new Error('This repository has no Markdown concept files. Add and push the OKF bundle, then try again.'); setBundleName(bundle.name); setConcepts(imported); setSelectedId(imported[0].id); setActiveType('All types'); setQuery('') } catch (error) { showViewerMessage(error instanceof Error ? error.message : 'Unable to open the GitHub bundle.') } }
  const reloadGraph = async () => { if (!currentBundleFiles.current.length) { showViewerMessage('Open a bundle before reloading the graph.'); return } const imported = await parseBundleFiles(currentBundleFiles.current, await loadIgnoredFileNames()); setConcepts(imported); setSelectedId(imported[0]?.id ?? null); setActiveType('All types'); setQuery('') }
  const selected = concepts.find((concept) => concept.id === selectedId) ?? concepts[0]; const types = ['All types', ...Array.from(new Set(concepts.map((concept) => concept.type)))]
  const filtered = useMemo(() => concepts.filter((concept) => (activeType === 'All types' || concept.type === activeType) && `${concept.title} ${concept.description} ${concept.tags.join(' ')}`.toLowerCase().includes(query.toLowerCase())), [activeType, concepts, query]); const visibleIds = new Set(filtered.map((concept) => concept.id)); const links = getGraphLinks(concepts); useMovableNodes(setConcepts, view); useGraphViewport(view, layoutResetKey); useBundleIdentity(bundleName); useAppFooter(); useReloadControl(reloadGraph); useExternalLinks(openGitHubBundle); useDocumentActions(concepts, bundleName); useSpeechControls(); usePreferencesPanel()
  return <div className="app-shell"><aside className="sidebar"><div className="brand"><div className="brand-mark"><Sparkles size={16} /></div><span>obviewus</span><span className="version">OKF 0.2</span></div><div className="workspace-select"><div><span className="eyebrow">WORKSPACE</span><strong>commerce-bundle</strong></div><ChevronDown size={15} /></div><nav><button className="nav-item"><BookOpen size={17} />All concepts <span className="nav-count">{concepts.length}</span></button><button className="nav-item"><List size={17} />Recent changes</button></nav><div className="sidebar-section"><span className="eyebrow">CONCEPT TYPES</span>{types.slice(1).map((type) => <button key={type} className="type-row" onClick={() => setActiveType(activeType === type ? 'All types' : type)}><i style={{ background: typeColors[type] ?? '#87909c' }} />{type}<span>{concepts.filter((concept) => concept.type === type).length}</span></button>)}</div><div className="sidebar-bottom"><button className="nav-item"><Settings2 size={17} />Preferences</button><div className="profile"><div className="avatar">AM</div><div><strong>Alex Morgan</strong><small>Local workspace</small></div><ChevronDown size={15} /></div></div></aside><main className="main-content"><header className="topbar"><div><span className="breadcrumb">BUNDLE</span><h1><b className="bundle-name">COMMERCE-BUNDLE</b></h1><span className="page-subtitle">Knowledge graph</span></div><div className="top-actions"><button className="icon-button" title="Arrange nodes and fit to view" aria-label="Arrange nodes and fit to view" onClick={rearrangeGraph}><Maximize size={18} /></button><button className="icon-button" title="Help"><CircleHelp size={18} /></button><button className="icon-button" title="GitHub"><Github size={18} /></button><button className="import-button" onClick={triggerBundleImport}><FileUp size={16} />Open bundle folder</button><input ref={fileInput} type="file" multiple webkitdirectory="" directory="" accept=".md" hidden onChange={handleBundleImport} /></div></header><section className="toolbar"><div className="search"><Search size={16} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search concepts, tags, descriptions..." /><kbd>/</kbd></div><div className="toolbar-divider" /><div className="filter"><Filter size={15} /><select value={activeType} onChange={(event) => setActiveType(event.target.value)}>{types.map((type) => <option key={type}>{type}</option>)}</select></div><div className="segmented"><button className={view === 'graph' ? 'selected' : ''} onClick={() => setView('graph')}><Network size={15} />Graph</button><button className={view === 'list' ? 'selected' : ''} onClick={() => setView('list')}><LayoutGrid size={15} />List</button></div><button className={`detail-toggle ${showDetails ? 'selected' : ''}`} onClick={() => setShowDetails(!showDetails)}><PanelRight size={16} /></button></section><div className={`content-grid ${showDetails ? '' : 'no-details'}`}><section className="canvas-panel">{view === 'graph' ? <div className="graph-canvas"><div className="canvas-label"><span>LIVE GRAPH</span><b>{filtered.length} concepts</b></div>{links.map(([source, target]) => { const a = concepts.find((concept) => concept.id === source); const b = concepts.find((concept) => concept.id === target); return a && b && visibleIds.has(source) && visibleIds.has(target) ? <svg key={`${source}-${target}`} className="edge"><line x1={`${a.x}%`} y1={`${a.y}%`} x2={`${b.x}%`} y2={`${b.y}%`} /></svg> : null })}{filtered.map((concept) => <button key={concept.id} className={`graph-node ${selectedId === concept.id ? 'selected' : ''}`} style={{ left: `${concept.x}%`, top: `${concept.y}%`, '--node-color': typeColors[concept.type] ?? '#87909c' } as React.CSSProperties} onClick={() => setSelectedId(concept.id)}><span className="node-dot" /><span className="node-label">{concept.title}</span><small>{concept.type}</small></button>)}<div className="graph-legend">{types.slice(1, 5).map((type) => <span key={type}><i style={{ background: typeColors[type] }} />{type}</span>)}</div><div className="zoom-controls"><button>+</button><span>100%</span><button>-</button><button>⌖</button></div></div> : <div className="concept-list">{filtered.map((concept) => <button className="list-row" key={concept.id} onClick={() => setSelectedId(concept.id)}><span className="list-icon" style={{ background: typeColors[concept.type] ?? '#87909c' }} /><span><strong>{concept.title}</strong><small>{concept.description}</small></span><em>{concept.type}</em><ChevronDown size={15} /></button>)}</div>}<footer className="canvas-footer"><span><span className="live-dot" />Synced just now</span><span>Drag to pan <b>·</b> Scroll to zoom</span></footer></section>{showDetails && selected && <aside className="details-panel"><div className="details-head"><span className="eyebrow">CONCEPT DETAILS</span><button className="close-button" onClick={() => setShowDetails(false)}><X size={17} /></button></div><div className="detail-title"><div className="large-icon" style={{ background: `${typeColors[selected.type] ?? '#87909c'}20`, color: typeColors[selected.type] ?? '#87909c' }}><Sparkles size={20} /></div><div><span className="type-label" style={{ color: typeColors[selected.type] ?? '#87909c' }}>{selected.type.toUpperCase()}</span><h2>{selected.title}</h2></div></div><p className="detail-description">{selected.description}</p><div className="badges"><span className={`badge ${selected.status}`}>{selected.status}</span><span className={`badge ${selected.trust}`}>{selected.trust}</span>{selected.stale && <span className="badge stale">stale</span>}</div><div className="detail-block"><span className="eyebrow">TAGS</span><div className="tags">{selected.tags.map((tag) => <span key={tag}>#{tag}</span>)}</div></div><div className="detail-block"><span className="eyebrow">PROVENANCE</span><div className="meta-row"><span>Generated by</span><strong>{selected.generated ?? 'Unknown'}</strong></div>{selected.resource && <div className="resource"><ExternalLink size={14} /><a href="#resource">{selected.resource}</a></div>}</div><div className="detail-block"><span className="eyebrow">DOCUMENT PREVIEW</span><div className="markdown-preview">{selected.body.split('\n').slice(0, 4).map((line, index) => <p key={index}>{line.replace(/^#+\s*/, '')}</p>)}</div></div><button className="open-doc">Open full document <ExternalLink size={15} /></button></aside>}</div></main></div>
}

export default App
