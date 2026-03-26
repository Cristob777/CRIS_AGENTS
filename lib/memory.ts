import Anthropic from '@anthropic-ai/sdk'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { AgentId, MemoryCategory } from '@/types'

const EXTRACTION_PROMPT = `Analyze this agent conversation and extract 0-3 key memories worth persisting.
Only extract genuinely important items: decisions made, user preferences discovered, key facts about the project, risks identified, or strategic insights.
If the conversation is casual or doesn't contain memorable information, return an empty array.

Return ONLY valid JSON — no markdown, no backticks, no explanation:
[{"content": "...", "category": "insight|decision|preference|fact|risk"}]

Categories:
- decision: A clear go/no-go or strategic choice was made
- preference: User expressed a preference about tech, approach, style
- fact: Key fact about the project, market, or business
- risk: A risk or concern was identified
- insight: A strategic insight or recommendation accepted

CONVERSATION:
`

interface Memory {
  content: string
  category: MemoryCategory
}

export async function extractMemories(
  conversation: string,
  anthropic: Anthropic,
): Promise<Memory[]> {
  try {
    const res = await anthropic.messages.create({
      model: 'claude-haiku-4-20250414',
      max_tokens: 512,
      messages: [{ role: 'user', content: EXTRACTION_PROMPT + conversation }],
    })

    const text = res.content[0]?.type === 'text' ? res.content[0].text : ''
    const parsed = JSON.parse(text.trim())

    if (!Array.isArray(parsed)) return []
    return parsed.filter(
      (m: Record<string, unknown>) =>
        typeof m.content === 'string' &&
        m.content.length > 10 &&
        ['insight', 'decision', 'preference', 'fact', 'risk'].includes(m.category as string)
    ) as Memory[]
  } catch {
    return []
  }
}

export async function saveMemories(
  supabase: SupabaseClient,
  projectId: string,
  agentId: string,
  memories: Memory[],
) {
  if (memories.length === 0) return
  await supabase.from('agent_memory').insert(
    memories.map(m => ({
      project_id: projectId,
      agent_id: agentId,
      content: m.content,
      category: m.category,
    }))
  )
}

export async function loadMemories(
  supabase: SupabaseClient,
  projectId: string,
  agentId: AgentId,
): Promise<string> {
  const { data: memories } = await supabase
    .from('agent_memory')
    .select('content, category, created_at')
    .eq('project_id', projectId)
    .eq('agent_id', agentId)
    .order('created_at', { ascending: false })
    .limit(20)

  if (!memories || memories.length === 0) return ''

  const lines = memories.map(m => `[${m.category.toUpperCase()}] ${m.content}`).join('\n')
  return `\n\n---\nYOUR PERSISTENT MEMORY (from previous sessions):\n${lines}\n---`
}

export async function loadAllMemories(
  supabase: SupabaseClient,
  projectId: string,
): Promise<string> {
  const { data: memories } = await supabase
    .from('agent_memory')
    .select('agent_id, content, category')
    .eq('project_id', projectId)
    .order('created_at', { ascending: false })
    .limit(30)

  if (!memories || memories.length === 0) return ''

  const lines = memories.map(m => `[${m.agent_id.toUpperCase()} · ${m.category}] ${m.content}`).join('\n')
  return `\n\n---\nTEAM MEMORY (key learnings across all agents):\n${lines}\n---`
}
