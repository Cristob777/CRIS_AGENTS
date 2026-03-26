'use client'

import { useState, useRef, useEffect, useCallback } from 'react'
import { AGENTS, AGENT_LIST, STARTERS } from '@/lib/agents'
import {
  messagesToMarkdown,
  allAgentsToMarkdown,
  downloadMarkdown,
  openPrintAsPdf,
  slugify,
} from '@/lib/exportChat'
import type { Project, AgentId, ChatMessage } from '@/types'

// ─── Props ────────────────────────────────────────────────────────────────────
interface Props {
  projects:        Project[]
  activeProject:   Project | null
  agentContext:    Record<string, string | null>
  initialMessages: Record<string, Array<{ role: string; content: string; ts: number }>>
}

// ─── Markdown renderer ────────────────────────────────────────────────────────
function ih(t: string) {
  return t
    .replace(/\*\*(.+?)\*\*/g, '<strong style="color:#f1f5f9;font-weight:700">$1</strong>')
    .replace(/`(.+?)`/g,       '<code style="font-family:monospace;font-size:11px;background:rgba(0,0,0,0.5);padding:1px 5px;border-radius:3px;color:#93c5fd">$1</code>')
    .replace(/\*(.+?)\*/g,     '<em style="color:#94a3b8">$1</em>')
}

function MD({ text }: { text: string }) {
  if (!text) return null
  const lines = text.split('\n')
  const out: React.ReactNode[] = []
  let i = 0, inCode = false, codeLines: string[] = [], lang = ''

  while (i < lines.length) {
    const l = lines[i]
    if (l.startsWith('```')) {
      if (!inCode) { inCode = true; lang = l.slice(3).trim(); codeLines = [] }
      else {
        out.push(
          <pre key={i} style={{ background:'rgba(0,0,0,0.5)', border:'1px solid rgba(255,255,255,0.07)', borderRadius:'10px', padding:'14px 16px', margin:'10px 0', overflowX:'auto', fontSize:'12px', fontFamily:'monospace', lineHeight:1.65, color:'#a5f3fc' }}>
            {lang && <div style={{ color:'#334155', fontSize:'9px', letterSpacing:'0.12em', marginBottom:'8px' }}>{lang.toUpperCase()}</div>}
            <code>{codeLines.join('\n')}</code>
          </pre>
        )
        inCode = false; codeLines = []; lang = ''
      }
      i++; continue
    }
    if (inCode) { codeLines.push(l); i++; continue }
    if (l.startsWith('## '))  { out.push(<h2 key={i} style={{ fontSize:'14px', fontWeight:700, color:'#f1f5f9', margin:'16px 0 7px' }}>{l.slice(3)}</h2>); i++; continue }
    if (l.startsWith('### ')) { out.push(<h3 key={i} style={{ fontSize:'13px', fontWeight:600, color:'#cbd5e1', margin:'12px 0 5px' }}>{l.slice(4)}</h3>); i++; continue }
    if (l.startsWith('- ') || l.startsWith('* ')) {
      out.push(<div key={i} style={{ display:'flex', gap:'8px', margin:'3px 0' }}><span style={{ color:'#475569', flexShrink:0 }}>–</span><span style={{ color:'#cbd5e1', fontSize:'13px', lineHeight:1.65 }} dangerouslySetInnerHTML={{ __html: ih(l.slice(2)) }}/></div>)
      i++; continue
    }
    if (/^\d+\.\s/.test(l)) {
      const n = l.match(/^(\d+)/)![1]
      out.push(<div key={i} style={{ display:'flex', gap:'8px', margin:'3px 0' }}><span style={{ color:'#475569', flexShrink:0, fontFamily:'monospace', fontSize:'11px', minWidth:'16px' }}>{n}</span><span style={{ color:'#cbd5e1', fontSize:'13px', lineHeight:1.65 }} dangerouslySetInnerHTML={{ __html: ih(l.replace(/^\d+\.\s/, '')) }}/></div>)
      i++; continue
    }
    if (l.startsWith('---')) { out.push(<hr key={i} style={{ border:'none', borderTop:'1px solid rgba(255,255,255,0.07)', margin:'12px 0' }}/>); i++; continue }
    if (!l.trim()) { out.push(<div key={i} style={{ height:'5px' }}/>); i++; continue }
    out.push(<p key={i} style={{ margin:'3px 0', color:'#cbd5e1', fontSize:'13px', lineHeight:1.7 }} dangerouslySetInnerHTML={{ __html: ih(l) }}/>)
    i++
  }
  return <>{out}</>
}

// ─── Small components ─────────────────────────────────────────────────────────
const Av = ({ id, size = 34, on }: { id: AgentId; size?: number; on?: boolean }) => {
  const a = AGENTS[id]
  return (
    <div style={{ width:size, height:size, borderRadius:size*0.3, flexShrink:0, background:on?a.glow:'rgba(255,255,255,0.04)', border:`1.5px solid ${on?a.border:'rgba(255,255,255,0.07)'}`, display:'flex', alignItems:'center', justifyContent:'center', fontSize:size*0.44, transition:'all 0.2s', boxShadow:on?`0 0 16px ${a.glow}`:'none' }}>
      {a.emoji}
    </div>
  )
}

const Pulse = ({ color, live }: { color: string; live?: boolean }) => (
  <div style={{ position:'relative', width:7, height:7, flexShrink:0 }}>
    <div style={{ width:7, height:7, borderRadius:'50%', background:color }}/>
    {live && <div style={{ position:'absolute', inset:0, borderRadius:'50%', background:color, animation:'ping 1.2s cubic-bezier(0,0,0.2,1) infinite' }}/>}
  </div>
)

const Dots = ({ id }: { id: AgentId }) => {
  const a = AGENTS[id]
  return (
    <div style={{ display:'flex', gap:'6px', padding:'4px 0' }}>
      {[0,1,2].map(i => <div key={i} style={{ width:6, height:6, borderRadius:'50%', background:a.color, animation:`bounce 1.1s ease-in-out ${i*0.16}s infinite` }}/>)}
    </div>
  )
}

const ftime = (ts: number) => new Date(ts).toLocaleTimeString('en', { hour:'2-digit', minute:'2-digit' })

// ─── Editable field ──────────────────────────────────────────────────────────
const fieldStyle = { width:'100%', background:'rgba(255,255,255,0.04)', border:'1px solid rgba(255,255,255,0.08)', borderRadius:'8px', padding:'8px 11px', color:'#f1f5f9', fontSize:'13px', fontFamily:'inherit', outline:'none', resize:'none' as const }

function EditField({ label, value, onSave, multiline }: { label: string; value: string; onSave: (v: string) => void; multiline?: boolean }) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft]     = useState(value)

  if (!editing) return (
    <div onClick={() => { setDraft(value); setEditing(true) }} style={{ cursor:'pointer', padding:'6px 0' }}>
      <div style={{ fontSize:'9px', fontWeight:700, color:'#334155', letterSpacing:'0.08em', marginBottom:'3px' }}>{label}</div>
      <div style={{ fontSize:'12px', color: value ? '#94a3b8' : '#1e293b', lineHeight:1.6 }}>{value || `Click to add ${label.toLowerCase()}...`}</div>
    </div>
  )

  const save = () => { if (draft !== value) onSave(draft); setEditing(false) }

  return (
    <div style={{ padding:'6px 0' }}>
      <div style={{ fontSize:'9px', fontWeight:700, color:'#F59E0B', letterSpacing:'0.08em', marginBottom:'3px' }}>{label}</div>
      {multiline
        ? <textarea value={draft} onChange={e => setDraft(e.target.value)} autoFocus rows={3} style={fieldStyle} onBlur={save} onKeyDown={e => { if (e.key==='Enter' && !e.shiftKey) { e.preventDefault(); save() } }}/>
        : <input value={draft} onChange={e => setDraft(e.target.value)} autoFocus style={fieldStyle} onBlur={save} onKeyDown={e => { if (e.key==='Enter') save(); if (e.key==='Escape') setEditing(false) }}/>
      }
    </div>
  )
}

// ─── Project switcher modal ───────────────────────────────────────────────────
function ProjectModal({ projects, active, onSelect, onClose, onNew, onUpdate }: {
  projects:  Project[]
  active:    Project | null
  onSelect:  (p: Project) => void
  onClose:   () => void
  onNew:     (name: string) => void
  onUpdate:  (p: Project) => void
}) {
  const [creating, setCreating] = useState(false)
  const [name, setName] = useState('')
  const [editingId, setEditingId] = useState<string | null>(null)

  const handleFieldSave = (p: Project, field: string, value: string) => {
    const updated = { ...p, [field]: value }
    onUpdate(updated)
    fetch(`/api/projects/${p.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ [field]: value }),
    })
  }

  return (
    <>
      <div onClick={onClose} style={{ position:'fixed', inset:0, background:'rgba(0,0,0,0.6)', zIndex:40 }}/>
      <div style={{ position:'fixed', top:'50%', left:'50%', transform:'translate(-50%,-50%)', width:380, maxHeight:'80vh', overflowY:'auto', background:'#0f0f12', border:'1px solid rgba(255,255,255,0.08)', borderRadius:'14px', zIndex:50, padding:'20px', fontFamily:"'Outfit',sans-serif" }}>
        <div style={{ fontSize:'13px', fontWeight:700, color:'#f1f5f9', marginBottom:'14px' }}>Projects</div>
        {projects.map(p => (
          <div key={p.id} style={{ marginBottom:'8px' }}>
            <div style={{ display:'flex', gap:'6px' }}>
              <button onClick={() => { onSelect(p); onClose() }} style={{ flex:1, textAlign:'left', padding:'10px 12px', borderRadius:'8px', border:`1px solid ${p.id===active?.id?'rgba(245,158,11,0.3)':'rgba(255,255,255,0.06)'}`, background:p.id===active?.id?'rgba(245,158,11,0.08)':'rgba(255,255,255,0.03)', cursor:'pointer', color:'#f1f5f9', fontSize:'13px', fontFamily:'inherit' }}>
                <div style={{ fontWeight:600 }}>{p.name}</div>
                {p.description && <div style={{ fontSize:'11px', color:'#475569', marginTop:'2px' }}>{p.description.slice(0,60)}{p.description.length>60?'…':''}</div>}
              </button>
              <button onClick={() => setEditingId(editingId === p.id ? null : p.id)} style={{ width:32, background:'rgba(255,255,255,0.04)', border:'1px solid rgba(255,255,255,0.06)', borderRadius:'8px', cursor:'pointer', color: editingId === p.id ? '#F59E0B' : '#334155', fontSize:'14px', fontFamily:'inherit', flexShrink:0 }}>✎</button>
            </div>
            {editingId === p.id && (
              <div style={{ padding:'10px 12px', marginTop:'6px', background:'rgba(255,255,255,0.02)', border:'1px solid rgba(255,255,255,0.06)', borderRadius:'8px' }}>
                <EditField label="NAME" value={p.name} onSave={v => handleFieldSave(p, 'name', v)}/>
                <EditField label="DESCRIPTION" value={p.description ?? ''} onSave={v => handleFieldSave(p, 'description', v)} multiline/>
                <EditField label="NICHE" value={p.niche ?? ''} onSave={v => handleFieldSave(p, 'niche', v)}/>
                <EditField label="BUSINESS MODEL" value={p.business_model ?? ''} onSave={v => handleFieldSave(p, 'business_model', v)}/>
              </div>
            )}
          </div>
        ))}
        {creating ? (
          <div style={{ marginTop:'10px' }}>
            <input value={name} onChange={e=>setName(e.target.value)} placeholder="Project name" autoFocus
              onKeyDown={e => { if (e.key==='Enter' && name.trim()) { onNew(name.trim()); onClose() } }}
              style={fieldStyle}/>
            <button onClick={() => { if(name.trim()) { onNew(name.trim()); onClose() } }}
              style={{ marginTop:'8px', width:'100%', padding:'9px', background:'#F59E0B', border:'none', borderRadius:'8px', color:'#000', fontSize:'13px', fontWeight:700, cursor:'pointer', fontFamily:'inherit' }}>
              Create
            </button>
          </div>
        ) : (
          <button onClick={() => setCreating(true)} style={{ width:'100%', marginTop:'8px', padding:'9px', background:'rgba(255,255,255,0.04)', border:'1px solid rgba(255,255,255,0.08)', borderRadius:'8px', color:'#475569', fontSize:'12px', cursor:'pointer', fontFamily:'inherit' }}>
            + New project
          </button>
        )}
      </div>
    </>
  )
}

// ─── Context panel ────────────────────────────────────────────────────────────
function CtxPanel({ project, context, onClose }: { project: Project; context: Record<string, string|null>; onClose: () => void }) {
  const entries = Object.entries(context).filter(([,v]) => v)
  return (
    <>
      <div className="ctx-overlay" onClick={onClose}/>
      <div className="ctx-panel">
        <div className="ctx-handle"/>
        <div style={{ padding:'16px 18px 12px', borderBottom:'1px solid rgba(255,255,255,0.06)', display:'flex', alignItems:'center', justifyContent:'space-between', flexShrink:0 }}>
          <div>
            <div style={{ fontSize:'10px', fontWeight:700, letterSpacing:'0.1em', color:'#334155' }}>PROJECT</div>
            <div style={{ fontSize:'15px', fontWeight:700, color:'#f1f5f9', marginTop:'2px' }}>{project.name}</div>
          </div>
          <button onClick={onClose} style={{ background:'rgba(255,255,255,0.06)', border:'none', color:'#64748b', width:30, height:30, borderRadius:'8px', cursor:'pointer', fontSize:'14px', display:'flex', alignItems:'center', justifyContent:'center' }}>✕</button>
        </div>
        {project.description && (
          <div style={{ padding:'12px 18px', borderBottom:'1px solid rgba(255,255,255,0.06)', flexShrink:0 }}>
            <div style={{ fontSize:'12px', color:'#475569', lineHeight:1.6 }}>{project.description}</div>
          </div>
        )}
        <div style={{ flex:1, overflowY:'auto', padding:'14px 18px' }}>
          <div style={{ fontSize:'10px', fontWeight:700, letterSpacing:'0.1em', color:'#1e293b', marginBottom:'12px' }}>
            AGENT OUTPUTS ({entries.length}/{AGENT_LIST.length})
          </div>
          {entries.length === 0
            ? <div style={{ fontSize:'12px', color:'#1e293b', textAlign:'center', marginTop:'28px', lineHeight:1.8 }}>No outputs yet.<br/>Start a conversation.</div>
            : entries.map(([aid, val]) => {
                const ag = AGENTS[aid as AgentId]
                if (!ag || !val) return null
                return (
                  <div key={aid} style={{ borderRadius:'10px', padding:'10px 12px', background:ag.glow, border:`1px solid ${ag.border}44`, marginBottom:'9px' }}>
                    <div style={{ display:'flex', alignItems:'center', gap:'6px', marginBottom:'5px' }}>
                      <span style={{ fontSize:'13px' }}>{ag.emoji}</span>
                      <span style={{ fontSize:'10px', fontWeight:700, color:ag.color, letterSpacing:'0.08em' }}>{ag.name.toUpperCase()}</span>
                    </div>
                    <div style={{ fontSize:'11px', color:'#64748b', lineHeight:1.6 }}>{val.slice(0,150)}{val.length>150?'…':''}</div>
                  </div>
                )
              })
          }
        </div>
      </div>
    </>
  )
}

// ─── Main component ───────────────────────────────────────────────────────────
export default function AgentChat({ projects: initialProjects, activeProject: initialProject, agentContext, initialMessages }: Props) {
  const [projects,  setProjects]  = useState(initialProjects)
  const [project,   setProject]   = useState(initialProject)
  const [activeId,  setActiveId]  = useState<AgentId>('strategy')
  const [convos,    setConvos]    = useState<Record<string, ChatMessage[]>>(
    Object.fromEntries(
      AGENT_LIST.map(a => [
        a.id,
        (initialMessages[a.id] ?? []).map((m, i) => ({ id: String(i), role: m.role as 'user'|'assistant', content: m.content, ts: m.ts }))
      ])
    )
  )
  const [context,   setContext]   = useState<Record<string, string|null>>(agentContext)
  const [input,     setInput]     = useState('')
  const [loading,   setLoading]   = useState(false)
  const [showCtx,   setShowCtx]   = useState(false)
  const [showProj,  setShowProj]  = useState(false)
  const [showExport, setShowExport] = useState(false)

  const endRef = useRef<HTMLDivElement>(null)
  const taRef  = useRef<HTMLTextAreaElement>(null)
  const exportRef = useRef<HTMLDivElement>(null)

  const agent    = AGENTS[activeId]
  const messages = convos[activeId]
  const ctxCount = Object.values(context).filter(Boolean).length

  useEffect(() => { endRef.current?.scrollIntoView({ behavior:'smooth' }) }, [convos, loading])

  useEffect(() => {
    if (!showExport) return
    const close = (e: MouseEvent) => {
      if (exportRef.current && !exportRef.current.contains(e.target as Node)) setShowExport(false)
    }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [showExport])

  const resize = () => {
    const el = taRef.current; if (!el) return
    el.style.height = 'auto'
    el.style.height = Math.min(el.scrollHeight, 140) + 'px'
  }

  const send = useCallback(async () => {
    if (!input.trim() || loading || !project) return
    const text = input.trim()
    setInput(''); if (taRef.current) taRef.current.style.height = 'auto'
    setLoading(true)

    const userMsg: ChatMessage = { id: String(Date.now()), role:'user', content:text, ts:Date.now() }
    const streamId = String(Date.now() + 1)

    setConvos(p => ({ ...p, [activeId]: [...p[activeId], userMsg] }))
    setConvos(p => ({ ...p, [activeId]: [...p[activeId], { id:streamId, role:'assistant', content:'', ts:Date.now(), streaming:true }] }))
    setLoading(false)

    // Build history (last 10 turns to stay within context)
    const history = convos[activeId].slice(-10).map(m => ({ role:m.role, content:m.content }))

    try {
      const res = await fetch('/api/agents/chat', {
        method: 'POST',
        headers: { 'Content-Type':'application/json' },
        body: JSON.stringify({
          project_id: project.id,
          agent_id:   activeId,
          messages:   [...history, { role:'user', content:text }],
        }),
      })

      if (!res.ok) throw new Error(`API error: ${res.status}`)

      const reader  = res.body!.getReader()
      const decoder = new TextDecoder()
      let full = ''

      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        for (const line of decoder.decode(value).split('\n').filter(l => l.startsWith('data: '))) {
          const d = line.slice(6)
          if (d === '[DONE]') continue
          try {
            const delta = JSON.parse(d)?.text || ''
            if (delta) {
              full += delta
              setConvos(p => ({ ...p, [activeId]: p[activeId].map(m => m.id===streamId ? {...m, content:full} : m) }))
            }
          } catch {}
        }
      }

      setConvos(p => ({ ...p, [activeId]: p[activeId].map(m => m.id===streamId ? {...m, streaming:false} : m) }))
      if (full) setContext(p => ({ ...p, [activeId]: full }))

    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : 'Unknown error'
      setConvos(p => ({ ...p, [activeId]: p[activeId].map(m => m.id===streamId ? {...m, content:`Error: ${msg}`, streaming:false} : m) }))
    }
  }, [input, loading, activeId, convos, project])

  const handleNewProject = async (name: string) => {
    const res = await fetch('/api/projects', {
      method: 'POST',
      headers: { 'Content-Type':'application/json' },
      body: JSON.stringify({ name }),
    })
    const newProject = await res.json()
    setProjects(p => [newProject, ...p])
    setProject(newProject)
    setContext(Object.fromEntries(AGENT_LIST.map(a => [a.id, null])))
    setConvos(Object.fromEntries(AGENT_LIST.map(a => [a.id, []])))
  }

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send() }
  }

  const toExportMsgs = (list: ChatMessage[]) =>
    list.filter(m => !m.streaming && m.content.trim()).map(m => ({ role: m.role, content: m.content, ts: m.ts }))

  const exportCurrentMarkdown = () => {
    const msgs = toExportMsgs(convos[activeId])
    if (msgs.length === 0) return
    const base = project ? slugify(project.name) : 'agentos'
    const md = messagesToMarkdown(agent, project, msgs)
    downloadMarkdown(`agentos-${base}-${activeId}.md`, md)
    setShowExport(false)
  }

  const exportAllMarkdown = () => {
    const data = AGENT_LIST.map(ag => ({
      agent: ag,
      messages: toExportMsgs(convos[ag.id]),
    }))
    if (!data.some(d => d.messages.length > 0)) return
    const base = project ? slugify(project.name) : 'agentos'
    const md = allAgentsToMarkdown(project, data)
    downloadMarkdown(`agentos-${base}-all-agents.md`, md)
    setShowExport(false)
  }

  const exportPrintPdf = () => {
    const msgs = toExportMsgs(convos[activeId])
    if (msgs.length === 0) return
    openPrintAsPdf(agent, project, msgs)
    setShowExport(false)
  }

  const hasExportable = toExportMsgs(convos[activeId]).length > 0
  const hasAnyExportable = AGENT_LIST.some(ag => toExportMsgs(convos[ag.id]).length > 0)

  return (
    <>
      <div className="shell">

        {/* ── Sidebar ─────────────────────────────────────────────────────── */}
        <aside className="sidebar">
          <div className="s-logo">
            <div style={{ fontSize:'15px', fontWeight:800, color:'#f1f5f9', letterSpacing:'-0.03em' }}>
              Agent<span style={{ color:'#F59E0B' }}>OS</span>
            </div>
            <div style={{ fontSize:'9px', color:'#1e293b', letterSpacing:'0.14em', marginTop:'1px', fontWeight:700 }}>
              {AGENT_LIST.length} AGENTS
            </div>
          </div>

          <nav className="s-nav">
            {AGENT_LIST.map(ag => {
              const on  = ag.id === activeId
              const cnt = convos[ag.id]?.filter(m => m.role==='assistant').length ?? 0
              return (
                <button key={ag.id} onClick={() => setActiveId(ag.id as AgentId)} className="nbtn"
                  style={{ background:on?ag.glow:'transparent', outline:`1px solid ${on?ag.border:'transparent'}` }}>
                  <Av id={ag.id as AgentId} size={28} on={on}/>
                  <div style={{ textAlign:'left', flex:1, minWidth:0 }}>
                    <div style={{ fontSize:'12px', fontWeight:on?600:400, color:on?'#f1f5f9':'#475569', overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{ag.name}</div>
                    <div style={{ fontSize:'9px', color:on?ag.color:'#1e293b', fontWeight:500, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{ag.title}</div>
                  </div>
                  {cnt > 0 && <div style={{ width:15, height:15, borderRadius:'50%', background:ag.color, fontSize:'8px', fontWeight:800, color:'#000', display:'flex', alignItems:'center', justifyContent:'center', flexShrink:0 }}>{cnt}</div>}
                </button>
              )
            })}
          </nav>

          <button onClick={() => setShowProj(true)} className="s-proj">
            <div style={{ fontSize:'9px', fontWeight:700, color:'#1e293b', letterSpacing:'0.1em', marginBottom:'3px' }}>PROJECT</div>
            <div style={{ fontSize:'11px', fontWeight:600, color:'#475569', overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{project?.name ?? 'No project'}</div>
            <div style={{ display:'flex', alignItems:'center', gap:'5px', marginTop:'4px' }}>
              <Pulse color="#F59E0B" live/><span style={{ fontSize:'10px', color:'#334155' }}>{project?.status ?? '—'}</span>
            </div>
          </button>
        </aside>

        {/* ── Chat column ──────────────────────────────────────────────────── */}
        <div className="chat-col">

          {/* Topbar */}
          <div className="topbar">
            <div style={{ display:'flex', alignItems:'center', gap:'10px' }}>
              <Av id={activeId} size={26} on/>
              <div>
                <span style={{ fontSize:'13px', fontWeight:700, color:'#f1f5f9' }}>{agent.name}</span>
                <span className="t-sub">{agent.title}</span>
              </div>
              <div style={{ display:'flex', alignItems:'center', gap:'5px', marginLeft:'2px' }}>
                <Pulse color={agent.color} live={loading}/>
                <span style={{ fontSize:'10px', color:'#334155' }}>{loading?'thinking…':'ready'}</span>
              </div>
            </div>

            <div style={{ display:'flex', alignItems:'center', gap:'8px' }}>
              <button onClick={() => setShowProj(true)} className="proj-btn">
                {(project?.name ?? 'No project').slice(0,20)}{(project?.name ?? '').length>20?'…':''}
              </button>
              <div ref={exportRef} style={{ position:'relative' }}>
                <button type="button" onClick={() => setShowExport(v => !v)} className="ctx-btn"
                  style={{ borderColor:'rgba(255,255,255,0.07)', color:'#475569', background:showExport?'rgba(255,255,255,0.07)':'rgba(255,255,255,0.03)' }}>
                  Export {showExport?'↑':'↓'}
                </button>
                {showExport && (
                  <div style={{ position:'absolute', top:'100%', right:0, marginTop:6, minWidth:200, background:'#12121a', border:'1px solid rgba(255,255,255,0.1)', borderRadius:10, padding:'6px 0', zIndex:60, boxShadow:'0 12px 40px rgba(0,0,0,0.45)' }}>
                    <button type="button" disabled={!hasExportable} onClick={exportCurrentMarkdown}
                      style={{ display:'block', width:'100%', textAlign:'left', padding:'8px 14px', border:'none', background:'none', color:hasExportable?'#e2e8f0':'#334155', fontSize:12, fontFamily:'inherit', cursor:hasExportable?'pointer':'default' }}>
                      Markdown · this agent
                    </button>
                    <button type="button" disabled={!hasAnyExportable} onClick={exportAllMarkdown}
                      style={{ display:'block', width:'100%', textAlign:'left', padding:'8px 14px', border:'none', background:'none', color:hasAnyExportable?'#e2e8f0':'#334155', fontSize:12, fontFamily:'inherit', cursor:hasAnyExportable?'pointer':'default' }}>
                      Markdown · all agents
                    </button>
                    <button type="button" disabled={!hasExportable} onClick={exportPrintPdf}
                      style={{ display:'block', width:'100%', textAlign:'left', padding:'8px 14px', border:'none', background:'none', color:hasExportable?'#e2e8f0':'#334155', fontSize:12, fontFamily:'inherit', cursor:hasExportable?'pointer':'default' }}>
                      PDF / print · this agent
                    </button>
                    <div style={{ padding:'6px 14px 4px', fontSize:10, color:'#1e293b', lineHeight:1.5 }}>
                      PDF: use “Save as PDF” in the print dialog.
                    </div>
                  </div>
                )}
              </div>
              <button onClick={() => setShowCtx(!showCtx)} className="ctx-btn"
                style={{ borderColor:ctxCount>0?'rgba(245,158,11,0.3)':'rgba(255,255,255,0.07)', color:ctxCount>0?'#F59E0B':'#475569', background:showCtx?'rgba(255,255,255,0.07)':'rgba(255,255,255,0.03)' }}>
                {ctxCount>0?`${ctxCount} ctx`:'Brief'} {showCtx?'↑':'↓'}
              </button>
            </div>
          </div>

          {/* Messages */}
          <div className="msgs">
            {messages.length === 0 && (
              <div style={{ flex:1, display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center', padding:'28px 16px', animation:'fadeUp 0.3s ease' }}>
                <div style={{ width:56, height:56, borderRadius:'17px', background:agent.glow, border:`1.5px solid ${agent.border}`, display:'flex', alignItems:'center', justifyContent:'center', fontSize:'23px', marginBottom:'13px', boxShadow:`0 0 30px ${agent.glow}` }}>
                  {agent.emoji}
                </div>
                <div style={{ fontSize:'16px', fontWeight:700, color:'#f1f5f9', marginBottom:'5px' }}>{agent.name} Agent</div>
                <div style={{ fontSize:'12px', color:'#334155', textAlign:'center', maxWidth:'260px', lineHeight:1.7 }}>
                  {agent.title} · <span style={{ color:agent.color }}>{project?.name ?? 'No project'}</span>
                </div>
                <div style={{ display:'flex', flexWrap:'wrap', gap:'7px', marginTop:'18px', justifyContent:'center', maxWidth:'320px' }}>
                  {STARTERS[activeId].map(s => (
                    <button key={s} onClick={() => { setInput(s); setTimeout(() => taRef.current?.focus(), 80) }}
                      style={{ fontSize:'12px', padding:'7px 13px', borderRadius:'8px', background:'rgba(255,255,255,0.03)', border:'1px solid rgba(255,255,255,0.08)', color:'#475569', cursor:'pointer', fontFamily:'inherit', WebkitTapHighlightColor:'transparent' }}>
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {messages.map((msg) => {
              const isUser = msg.role === 'user'
              return (
                <div key={msg.id} style={{ display:'flex', gap:'10px', padding:'3px 0', flexDirection:isUser?'row-reverse':'row', animation:'fadeUp 0.22s ease' }}>
                  {!isUser && <Av id={activeId} size={28} on/>}
                  <div style={{ maxWidth:'82%' }}>
                    {!isUser && <div style={{ fontSize:'9px', fontWeight:700, color:agent.color, letterSpacing:'0.1em', marginBottom:'4px', textTransform:'uppercase' }}>{agent.name} · {ftime(msg.ts)}</div>}
                    <div style={{ background:isUser?'rgba(255,255,255,0.07)':'rgba(255,255,255,0.025)', border:`1px solid ${isUser?'rgba(255,255,255,0.12)':agent.border+'55'}`, borderRadius:isUser?'16px 4px 16px 16px':'4px 16px 16px 16px', padding:'11px 15px', boxShadow:isUser?'none':`0 4px 20px ${agent.glow}` }}>
                      {isUser
                        ? <p style={{ margin:0, color:'#e2e8f0', fontSize:'14px', lineHeight:1.65 }}>{msg.content}</p>
                        : <><MD text={msg.content}/>{msg.streaming && <span style={{ display:'inline-block', width:'2px', height:'13px', background:agent.color, marginLeft:'2px', verticalAlign:'middle', animation:'blink 0.75s step-end infinite' }}/>}</>
                      }
                    </div>
                    {isUser && <div style={{ fontSize:'10px', color:'#1e293b', textAlign:'right', marginTop:'3px' }}>{ftime(msg.ts)}</div>}
                  </div>
                </div>
              )
            })}

            {loading && (
              <div style={{ display:'flex', gap:'10px', padding:'3px 0' }}>
                <Av id={activeId} size={28} on/>
                <div style={{ background:'rgba(255,255,255,0.03)', border:`1px solid ${agent.border}44`, borderRadius:'4px 16px 16px 16px', padding:'11px 14px' }}>
                  <Dots id={activeId}/>
                </div>
              </div>
            )}

            <div ref={endRef}/>
          </div>

          {/* Input */}
          <div className="izone">
            <div className="iwrap">
              <textarea ref={taRef} value={input} onChange={e => { setInput(e.target.value); resize() }} onKeyDown={onKey}
                placeholder={`Ask ${agent.name}…`} rows={1} className="ita"/>
              <button onClick={send} disabled={!input.trim()} className="sbtn"
                style={{ background:input.trim()?`linear-gradient(135deg,${agent.color},${agent.color}bb)`:'rgba(255,255,255,0.05)', boxShadow:input.trim()?`0 4px 14px ${agent.glow}`:'none', cursor:input.trim()?'pointer':'default' }}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={input.trim()?'#000':'#2d3748'} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/>
                </svg>
              </button>
            </div>
            <div className="ihint">Enter to send · Shift+Enter for new line</div>
          </div>
        </div>

        {/* ── Context panel ────────────────────────────────────────────────── */}
        {showCtx && project && <CtxPanel project={project} context={context} onClose={() => setShowCtx(false)}/>}

        {/* ── Project modal ────────────────────────────────────────────────── */}
        {showProj && (
          <ProjectModal
            projects={projects}
            active={project}
            onSelect={p => { setProject(p); setContext(agentContext); }}
            onClose={() => setShowProj(false)}
            onNew={handleNewProject}
            onUpdate={p => { setProject(p); setProjects(prev => prev.map(x => x.id === p.id ? p : x)); }}
          />
        )}

        {/* ── Bottom tab bar (mobile) ──────────────────────────────────────── */}
        <nav className="tbar">
          {AGENT_LIST.map(ag => {
            const on  = ag.id === activeId
            const cnt = convos[ag.id]?.filter(m => m.role==='assistant').length ?? 0
            return (
              <button key={ag.id} onClick={() => setActiveId(ag.id as AgentId)} className="tbtn"
                style={{ borderTop:`2px solid ${on?ag.color:'transparent'}` }}>
                <span style={{ fontSize:'16px', lineHeight:1 }}>{ag.emoji}</span>
                <span className="tlbl" style={{ color:on?ag.color:'#334155', fontWeight:on?700:400 }}>{ag.name}</span>
                {cnt > 0 && <div className="tbdg" style={{ background:ag.color }}>{cnt}</div>}
              </button>
            )
          })}
        </nav>

      </div>
    </>
  )
}

