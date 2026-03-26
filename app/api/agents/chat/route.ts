import Anthropic from '@anthropic-ai/sdk'
import { createClient } from '@/lib/supabase/server'
import { AGENTS, buildContextBlock } from '@/lib/agents'
import { extractMemories, saveMemories, loadMemories } from '@/lib/memory'
import { z } from 'zod'
import type { AgentId } from '@/types'

export const runtime = 'edge'

const VALID_AGENTS = [
  'strategy','code','market','marketing','finance',
  'prompts','cybersecurity','legal','tokenizer','research',
] as const

const bodySchema = z.object({
  project_id: z.string().uuid(),
  agent_id:   z.enum(VALID_AGENTS),
  messages:   z.array(z.object({ role: z.enum(['user','assistant']), content: z.string() })),
})

// ─── MCP Server definitions (activated via env vars) ──────────────────────────
interface McpServer {
  type: 'url'
  url: string
  name: string
  authorization_token?: string
}

/** Placeholder env values must not be sent as Bearer tokens — Anthropic rejects the whole MCP request. */
function isRealMcpToken(token: string | undefined): token is string {
  if (!token) return false
  const t = token.trim()
  if (t.length < 16) return false
  const lower = t.toLowerCase()
  if (lower === 'tu-token') return false
  if (lower.startsWith('your-')) return false
  if (lower === 'sk-ant-...') return false
  return true
}

function buildMcpServers(): Record<string, McpServer | null> {
  const make = (name: string, urlEnv: string, tokenEnv: string): McpServer | null => {
    const url = process.env[urlEnv]?.trim()
    if (!url) return null
    const token = process.env[tokenEnv]?.trim()
    if (!isRealMcpToken(token)) return null
    return { type: 'url', url, name, authorization_token: token }
  }

  return {
    supabase: make('supabase', 'MCP_SUPABASE_URL', 'MCP_SUPABASE_TOKEN'),
    github:   make('github',   'MCP_GITHUB_URL',   'MCP_GITHUB_TOKEN'),
    vercel:   make('vercel',   'MCP_VERCEL_URL',   'MCP_VERCEL_TOKEN'),
    notion:   make('notion',   'MCP_NOTION_URL',   'MCP_NOTION_TOKEN'),
    gmail:    make('gmail',    'MCP_GMAIL_URL',     'MCP_GMAIL_TOKEN'),
    gcal:     make('gcal',     'MCP_GCAL_URL',      'MCP_GCAL_TOKEN'),
  }
}

const MCP_AGENT_MAP: Record<AgentId, string[]> = {
  strategy:      ['supabase', 'github', 'notion', 'gcal'],
  code:          ['supabase', 'github', 'vercel'],
  market:        [],
  marketing:     ['gmail', 'notion', 'gcal'],
  finance:       ['supabase', 'notion'],
  prompts:       ['github', 'notion'],
  cybersecurity: ['supabase', 'github'],
  legal:         ['notion'],
  tokenizer:     ['supabase', 'github'],
  research:      [],
}

function getMcpConfig(agentId: AgentId) {
  const allServers = buildMcpServers()
  const needed = MCP_AGENT_MAP[agentId]
  const servers: McpServer[] = []
  const tools: Array<{ type: 'mcp_toolset'; mcp_server_name: string }> = []

  for (const name of needed) {
    const server = allServers[name]
    if (server) {
      servers.push(server)
      tools.push({ type: 'mcp_toolset', mcp_server_name: name })
    }
  }

  return servers.length > 0 ? { servers, tools } : null
}

// ─── POST handler ─────────────────────────────────────────────────────────────
export async function POST(req: Request) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return new Response('Unauthorized', { status: 401 })

  const body = bodySchema.parse(await req.json())
  const { project_id, agent_id, messages } = body

  const [{ data: ctxRows }, { data: projectRow }] = await Promise.all([
    supabase.from('agent_context').select('agent_id, content').eq('project_id', project_id),
    supabase.from('projects').select('name, description, niche, business_model').eq('id', project_id).single(),
  ])

  const contexts: Record<string, string | null> = {}
  ctxRows?.forEach(row => { contexts[row.agent_id] = row.content })

  const agent = AGENTS[agent_id as AgentId]
  const memoryBlock = await loadMemories(supabase, project_id, agent_id as AgentId)
  const systemPrompt = agent.system + buildContextBlock(contexts, agent_id as AgentId, projectRow) + memoryBlock

  const { data: convo } = await supabase
    .from('conversations')
    .upsert(
      { user_id: user.id, project_id, agent_id },
      { onConflict: 'project_id,agent_id' }
    )
    .select()
    .single()

  const lastUserMsg = [...messages].reverse().find(m => m.role === 'user')
  if (lastUserMsg && convo) {
    await supabase.from('messages').insert({
      conversation_id: convo.id,
      role: 'user',
      content: lastUserMsg.content,
    })
  }

  const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY! })
  const formattedMessages = messages.map(m => ({ role: m.role as 'user' | 'assistant', content: m.content }))

  const mcpConfig = getMcpConfig(agent_id as AgentId)
  const isResearch = agent_id === 'research'
  const useMcp = mcpConfig !== null

  // ─── Shared stream handler ─────────────────────────────────────────────
  const encoder = new TextEncoder()
  let fullResponse = ''

  async function handleStreamEvents(
    events: AsyncIterable<{ type: string; delta?: { type?: string; text?: string } }>,
    controller: ReadableStreamDefaultController,
  ) {
    for await (const event of events) {
      if (event.type === 'content_block_delta' && event.delta?.type === 'text_delta' && event.delta.text) {
        fullResponse += event.delta.text
        controller.enqueue(encoder.encode(`data: ${JSON.stringify({ text: event.delta.text })}\n\n`))
      }
      if (event.type === 'message_stop') {
        controller.enqueue(encoder.encode('data: [DONE]\n\n'))

        if (convo && fullResponse) {
          const lastUser = [...messages].reverse().find(m => m.role === 'user')?.content ?? ''
          const convoSummary = `USER: ${lastUser}\nASSISTANT: ${fullResponse.slice(0, 2000)}`

          await Promise.all([
            supabase.from('messages').insert({
              conversation_id: convo.id,
              role: 'assistant',
              content: fullResponse,
            }),
            supabase.from('agent_context').upsert(
              { project_id, agent_id, content: fullResponse },
              { onConflict: 'project_id,agent_id' }
            ),
          ])

          // Extract & save memories in background (non-blocking)
          extractMemories(convoSummary, anthropic).then(memories => {
            if (memories.length > 0) {
              saveMemories(supabase, project_id, agent_id, memories)
            }
          }).catch(() => {})
        }

        controller.close()
      }
    }
  }

  // ─── Create stream ────────────────────────────────────────────────────
  async function streamStandard() {
    const createParams: Anthropic.MessageCreateParamsStreaming = {
      model:      'claude-sonnet-4-20250514',
      max_tokens: 4096,
      system:     systemPrompt,
      messages:   formattedMessages,
      stream:     true,
    }
    if (isResearch) {
      createParams.tools = [
        { type: 'web_search_20250305', name: 'web_search', max_uses: 5 } as unknown as Anthropic.Tool,
      ]
    }
    return anthropic.messages.create(createParams)
  }

  const readable = new ReadableStream({
    async start(controller) {
      try {
        if (useMcp && mcpConfig) {
          try {
            const betaStream = anthropic.beta.messages.stream({
              model:       'claude-sonnet-4-20250514',
              max_tokens:  4096,
              system:      systemPrompt,
              messages:    formattedMessages,
              mcp_servers: mcpConfig.servers as unknown as Anthropic.Beta.Messages.BetaRequestMCPServerURLDefinition[],
              tools:       mcpConfig.tools as unknown as Anthropic.Beta.Messages.BetaToolUnion[],
              betas:       ['mcp-client-2025-11-20'],
            })
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            await handleStreamEvents(betaStream as any, controller)
          } catch {
            fullResponse = ''
            const stdStream = await streamStandard()
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            await handleStreamEvents(stdStream as any, controller)
          }
        } else {
          const stdStream = await streamStandard()
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          await handleStreamEvents(stdStream as any, controller)
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Stream error'
        controller.enqueue(encoder.encode(`data: ${JSON.stringify({ error: msg })}\n\n`))
        controller.enqueue(encoder.encode('data: [DONE]\n\n'))
        controller.close()
      }
    },
  })

  return new Response(readable, {
    headers: {
      'Content-Type':  'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection':    'keep-alive',
    },
  })
}
