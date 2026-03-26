import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import AgentChat from '@/components/AgentChat'
import type { Project } from '@/types'

export default async function AppPage() {
  const supabase = await createClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  // Load projects
  const { data: projects } = await supabase
    .from('projects')
    .select('*')
    .eq('user_id', user.id)
    .order('updated_at', { ascending: false })

  // Auto-create first project if none exist
  let projectList: Project[] = projects ?? []
  if (projectList.length === 0) {
    const { data: newProject } = await supabase
      .from('projects')
      .insert({
        user_id: user.id,
        name: 'My First Project',
        description: 'Describe your project here — the agents will use this as context.',
        status: 'active',
      })
      .select()
      .single()

    if (newProject) projectList = [newProject]
  }

  const activeProject = projectList[0]

  let agentContext: Record<string, string | null> = {}
  let initialMessages: Record<string, Array<{ role: string; content: string; ts: number }>> = {}

  if (activeProject) {
    const { data: contextRows } = await supabase
      .from('agent_context')
      .select('agent_id, content')
      .eq('project_id', activeProject.id)

    contextRows?.forEach(row => {
      agentContext[row.agent_id] = row.content
    })

    const { data: conversations } = await supabase
      .from('conversations')
      .select('id, agent_id')
      .eq('project_id', activeProject.id)

    if (conversations && conversations.length > 0) {
      for (const convo of conversations) {
        const { data: msgs } = await supabase
          .from('messages')
          .select('role, content, created_at')
          .eq('conversation_id', convo.id)
          .order('created_at', { ascending: true })
          .limit(20)

        if (msgs && msgs.length > 0) {
          initialMessages[convo.agent_id] = msgs.map(m => ({
            role: m.role,
            content: m.content,
            ts: new Date(m.created_at).getTime(),
          }))
        }
      }
    }
  }

  return (
    <AgentChat
      projects={projectList}
      activeProject={activeProject ?? null}
      agentContext={agentContext}
      initialMessages={initialMessages}
    />
  )
}
