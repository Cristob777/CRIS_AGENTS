import { createClient } from '@/lib/supabase/server'
import { z } from 'zod'

const createSchema = z.object({
  name:           z.string().min(1).max(100),
  description:    z.string().optional(),
  niche:          z.string().optional(),
  business_model: z.string().optional(),
})

export async function GET() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 })

  const { data, error } = await supabase
    .from('projects')
    .select('*')
    .eq('user_id', user.id)
    .order('updated_at', { ascending: false })

  if (error) return Response.json({ error: error.message }, { status: 500 })
  return Response.json(data)
}

export async function POST(req: Request) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 })

  const body = createSchema.parse(await req.json())

  const { data, error } = await supabase
    .from('projects')
    .insert({ user_id: user.id, ...body })
    .select()
    .single()

  if (error) return Response.json({ error: error.message }, { status: 500 })
  return Response.json(data, { status: 201 })
}
