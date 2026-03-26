# AgentOS — Project Memory for Claude Code

## What This Is
A private AI team OS for a solo founder. 9 specialized agents with shared project context, 
persistent memory, streaming chat, and MCP integrations.
Built with Next.js 14 + TypeScript + Supabase + Anthropic Claude.
Deploy target: Vercel (frontend) + Supabase (backend).

## Current Stack
- Framework: Next.js 14 App Router
- Language: TypeScript (strict)
- Styling: Tailwind CSS (no component libraries, custom CSS-in-JS in components)
- Backend: Supabase (Postgres + Auth + RLS + Storage)
- AI: Anthropic claude-sonnet-4-20250514 (streaming via SSE)
- Auth: Magic link (no passwords)
- Deploy: Vercel + Supabase

## The 9 Agents (lib/agents.ts)
strategy | code | market | marketing | finance | prompts | cybersecurity | legal | tokenizer
Each has: id, name, title, emoji, color, glow, border, system prompt, starters.
Adding a new agent = add to AgentId type + AGENTS object + STARTERS. UI picks it up automatically.

## Database Schema (Supabase)
- projects — user's projects (name, description, niche, business_model, status)
- conversations — one per agent per project (unique: project_id + agent_id)
- messages — chat history (role: user|assistant, content, created_at)
- agent_context — latest output per agent per project (shared context between agents)
All tables have RLS. Owner-only access via auth.uid() = user_id.

## Key Architecture Decisions
- Agent context is SHARED — every agent reads what others have output before responding
- Streaming via SSE (text/event-stream) — not Vercel AI SDK, raw ReadableStream
- Server Components for data loading, Client Components for chat UI
- No multi-user yet — single founder, private use
- AgentId is a union type — add new agents by extending the type and AGENTS record
- Zod validation on all API inputs

## File Structure
app/(app)/page.tsx         — main page, loads data server-side
app/(app)/layout.tsx       — auth guard
app/(auth)/login/page.tsx  — magic link login
app/api/agents/chat/route.ts  — streaming chat endpoint (edge runtime)
app/api/projects/route.ts     — GET + POST projects
app/api/projects/[id]/route.ts — PATCH + DELETE project
app/auth/callback/route.ts    — magic link callback
components/AgentChat.tsx   — full client-side chat UI (all agents)
lib/agents.ts              — agent definitions, system prompts, context builder
lib/supabase/client.ts     — browser client
lib/supabase/server.ts     — server client (SSR)
types/index.ts             — all shared TypeScript types

## Environment Variables Required
NEXT_PUBLIC_SUPABASE_URL
NEXT_PUBLIC_SUPABASE_ANON_KEY
ANTHROPIC_API_KEY
NEXT_PUBLIC_SITE_URL

## MCP Integration Plan (PRIORITY — implement next)

### Why MCP
MCP turns AgentOS from a chat UI into a system that executes in the world.
Without MCP: agents give text advice.
With MCP: agents create GitHub issues, query Supabase directly, deploy to Vercel,
          send emails, update Notion docs, read Google Calendar.

### MCP Servers to Integrate (in priority order)

1. SUPABASE MCP
   Why: Agents can query the DB directly, run migrations, inspect tables
   URL: https://mcp.supabase.com/mcp
   Use case: "Check how many projects I have" / "Run this migration"
   Setup: Already connected in claude.ai — auto-available in Claude Code

2. GITHUB MCP  
   Why: Agents can create issues, PRs, read code, commit changes
   URL: https://api.githubcopilot.com/mcp/
   Use case: Code agent creates PR / Strategy agent creates issue from decision
   Setup: Already connected in claude.ai — auto-available in Claude Code

3. VERCEL MCP
   Why: Deploy, check build status, manage env vars
   URL: https://mcp.vercel.com
   Use case: "Deploy current main to production"
   Setup: Already connected in claude.ai — auto-available in Claude Code

4. NOTION MCP
   Why: Agents can write decisions, docs, and plans to Notion
   URL: https://mcp.notion.com/mcp  
   Use case: Strategy agent saves go/no-go decision to Notion doc
   Setup: Already connected in claude.ai — auto-available in Claude Code

5. GMAIL MCP
   Why: Marketing agent can draft and send outreach emails
   URL: https://gmail.mcp.claude.com/mcp
   Use case: "Send the cold outreach email we just wrote to this contact"
   Setup: Already connected in claude.ai — auto-available in Claude Code

6. GOOGLE CALENDAR MCP
   Why: Strategy agent can schedule tasks and deadlines
   URL: https://gcal.mcp.claude.com/mcp
   Use case: "Block 2 hours tomorrow for the DataFlow outreach"
   Setup: Already connected in claude.ai — auto-available in Claude Code

### How to Wire MCP into AgentOS API

The chat API route needs to pass mcp_servers to the Anthropic call.
Each agent gets relevant MCP servers based on its role:

```
strategy    → supabase + github + notion + gcal
code        → supabase + github + vercel
market      → none (research via web_search tool)
marketing   → gmail + notion + gcal
finance     → supabase + notion
prompts     → github + notion
cybersecurity → supabase + github
legal       → notion
tokenizer   → supabase + github
```

### MCP Implementation in API Route

In app/api/agents/chat/route.ts, add mcp_servers to the Anthropic call:

```typescript
const MCP_BY_AGENT: Record<AgentId, Array<{type: string; url: string; name: string}>> = {
  strategy:      [SUPABASE_MCP, GITHUB_MCP, NOTION_MCP, GCAL_MCP],
  code:          [SUPABASE_MCP, GITHUB_MCP, VERCEL_MCP],
  market:        [],
  marketing:     [GMAIL_MCP, NOTION_MCP, GCAL_MCP],
  finance:       [SUPABASE_MCP, NOTION_MCP],
  prompts:       [GITHUB_MCP, NOTION_MCP],
  cybersecurity: [SUPABASE_MCP, GITHUB_MCP],
  legal:         [NOTION_MCP],
  tokenizer:     [SUPABASE_MCP, GITHUB_MCP],
}

// In the Anthropic messages.create call:
const response = await anthropic.messages.create({
  model: 'claude-sonnet-4-20250514',
  max_tokens: 2048,
  system: systemPrompt,
  messages: messages,
  mcp_servers: MCP_BY_AGENT[agent_id],  // ← ADD THIS
  stream: true,
})
```

### Research Agent (Add Next)
New agent with web_search tool for real-time market intelligence.
```typescript
research: {
  id: 'research', name: 'Research', title: 'Research Analyst', emoji: '⊕',
  color: '#FB923C', glow: 'rgba(251,146,60,0.13)', border: 'rgba(251,146,60,0.3)',
}
```
API: add web_search tool to Anthropic call for this agent only.

## Coding Rules
- Never use 'any' type
- Always validate API inputs with Zod
- Always handle loading + error states in UI
- Keep agent system prompts in lib/agents.ts only — never inline in routes
- All Supabase queries go through lib/supabase/ — never import client directly in components
- Mobile-first CSS — @media(max-width:640px) for all breakpoints
- font-size: 16px minimum on mobile inputs (prevents iOS zoom)
- Use 100dvh not 100vh for full-height mobile layouts

## Commands
npm run dev      — local development
npm run build    — production build
npm run lint     — ESLint check
vercel           — deploy to production
claude           — open Claude Code in this project

## What's Built
✓ Auth (magic link)
✓ 9 agents with specialized system prompts
✓ Shared context between agents
✓ Streaming responses (SSE)
✓ Project CRUD
✓ Persistent messages in Supabase
✓ Responsive UI (desktop sidebar + mobile tab bar)
✓ Project switcher

## What's Next (Priority Order)
1. MCP integration in API route (wires real execution to agents)
2. Research agent with web_search tool
3. Persistent memory cross-session per agent
4. Project context editor (edit description/niche/model inline)
5. Export conversations to Markdown/PDF
6. Ops agent (n8n/Make workflow designer)
7. Data agent (analytics interpreter)
8. SaaS conversion (multi-user, billing, onboarding)
