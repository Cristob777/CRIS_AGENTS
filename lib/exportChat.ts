import type { Project, AgentDef } from '@/types'

export interface ExportMessage {
  role: string
  content: string
  ts: number
}

function formatTime(ts: number) {
  return new Date(ts).toLocaleString(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  })
}

function escapeHtml(s: string) {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

/** Build markdown for one agent thread */
export function messagesToMarkdown(
  agent: AgentDef,
  project: Project | null,
  messages: ExportMessage[],
): string {
  const lines: string[] = []
  lines.push(`# AgentOS — ${agent.name} (${agent.title})`)
  lines.push('')
  if (project) {
    lines.push(`**Project:** ${project.name}`)
    if (project.description) lines.push(`**Description:** ${project.description}`)
    if (project.niche) lines.push(`**Niche:** ${project.niche}`)
    if (project.business_model) lines.push(`**Business model:** ${project.business_model}`)
    lines.push('')
  }
  lines.push(`_Exported ${new Date().toISOString()}_`)
  lines.push('')
  lines.push('---')
  lines.push('')

  for (const m of messages) {
    if (!m.content.trim()) continue
    const who = m.role === 'user' ? '**You**' : `**${agent.name}**`
    lines.push(`### ${who} · ${formatTime(m.ts)}`)
    lines.push('')
    lines.push(m.content.trim())
    lines.push('')
  }

  return lines.join('\n')
}

/** Combined export: all agents with messages */
export function allAgentsToMarkdown(
  project: Project | null,
  data: Array<{ agent: AgentDef; messages: ExportMessage[] }>,
): string {
  const lines: string[] = []
  lines.push('# AgentOS — Full project export')
  lines.push('')
  if (project) {
    lines.push(`**Project:** ${project.name}`)
    if (project.description) lines.push(`**Description:** ${project.description}`)
    lines.push('')
  }
  lines.push(`_Exported ${new Date().toISOString()}_`)
  lines.push('')
  lines.push('---')
  lines.push('')

  for (const { agent, messages } of data) {
    const nonEmpty = messages.filter(m => m.content.trim())
    if (nonEmpty.length === 0) continue
    lines.push(`## ${agent.emoji} ${agent.name} — ${agent.title}`)
    lines.push('')
    for (const m of nonEmpty) {
      const who = m.role === 'user' ? 'You' : agent.name
      lines.push(`**${who}** · ${formatTime(m.ts)}`)
      lines.push('')
      lines.push(m.content.trim())
      lines.push('')
    }
    lines.push('---')
    lines.push('')
  }

  return lines.join('\n').trimEnd() + '\n'
}

export function downloadMarkdown(filename: string, content: string) {
  const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename.endsWith('.md') ? filename : `${filename}.md`
  a.click()
  URL.revokeObjectURL(url)
}

/** Printable HTML — user picks "Save as PDF" in the print dialog */
export function openPrintAsPdf(
  agent: AgentDef,
  project: Project | null,
  messages: ExportMessage[],
) {
  const title = `${agent.name} — ${project?.name ?? 'AgentOS'}`
  const meta: string[] = []
  if (project) {
    meta.push(`<p><strong>Project</strong> ${escapeHtml(project.name)}</p>`)
    if (project.description) meta.push(`<p>${escapeHtml(project.description)}</p>`)
  }
  meta.push(`<p style="color:#666;font-size:12px">Exported ${escapeHtml(new Date().toLocaleString())}</p>`)

  const blocks = messages
    .filter(m => m.content.trim())
    .map(m => {
      const who = m.role === 'user' ? 'You' : agent.name
      return `<div style="margin:16px 0;padding:12px;border-left:3px solid ${m.role === 'user' ? '#64748b' : '#F59E0B'};background:#f8fafc">
        <div style="font-size:11px;color:#64748b;margin-bottom:6px">${escapeHtml(who)} · ${escapeHtml(formatTime(m.ts))}</div>
        <div style="white-space:pre-wrap">${escapeHtml(m.content)}</div>
      </div>`
    })
    .join('')

  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"/><title>${escapeHtml(title)}</title>
<style>
  body{font-family:system-ui,-apple-system,sans-serif;max-width:760px;margin:32px auto;padding:0 20px;color:#0f172a;line-height:1.5;font-size:14px;}
  h1{font-size:20px;margin:0 0 16px;}
  @media print{body{margin:16px;}}
</style></head><body>
<h1>${escapeHtml(title)}</h1>
${meta.join('')}
${blocks}
</body></html>`

  const w = window.open('', '_blank')
  if (!w) return
  w.document.write(html)
  w.document.close()
  w.focus()
  setTimeout(() => { w.print() }, 250)
}

export function slugify(s: string) {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48) || 'export'
}
