-- ============================================================
-- Agent OS — Database Schema
-- Run this in: Supabase Dashboard → SQL Editor
-- ============================================================

-- PROJECTS
CREATE TABLE IF NOT EXISTS projects (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id        UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  name           TEXT NOT NULL,
  description    TEXT,
  niche          TEXT,
  business_model TEXT,
  status         TEXT DEFAULT 'active' CHECK (status IN ('active','paused','archived')),
  created_at     TIMESTAMPTZ DEFAULT now(),
  updated_at     TIMESTAMPTZ DEFAULT now()
);

-- CONVERSATIONS (one per agent per project)
CREATE TABLE IF NOT EXISTS conversations (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  project_id UUID REFERENCES projects(id) ON DELETE CASCADE,
  agent_id   TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(project_id, agent_id)
);

-- MESSAGES
CREATE TABLE IF NOT EXISTS messages (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID REFERENCES conversations(id) ON DELETE CASCADE,
  role            TEXT NOT NULL CHECK (role IN ('user','assistant')),
  content         TEXT NOT NULL,
  created_at      TIMESTAMPTZ DEFAULT now()
);

-- AGENT CONTEXT (shared outputs between agents, per project)
CREATE TABLE IF NOT EXISTS agent_context (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID REFERENCES projects(id) ON DELETE CASCADE,
  agent_id   TEXT NOT NULL,
  content    TEXT NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(project_id, agent_id)
);

-- Auto-update updated_at
CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$ BEGIN NEW.updated_at = now(); RETURN NEW; END; $$ LANGUAGE plpgsql;

CREATE TRIGGER projects_updated_at       BEFORE UPDATE ON projects       FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER conversations_updated_at  BEFORE UPDATE ON conversations  FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER agent_context_updated_at  BEFORE UPDATE ON agent_context  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- RLS
ALTER TABLE projects       ENABLE ROW LEVEL SECURITY;
ALTER TABLE conversations  ENABLE ROW LEVEL SECURITY;
ALTER TABLE messages       ENABLE ROW LEVEL SECURITY;
ALTER TABLE agent_context  ENABLE ROW LEVEL SECURITY;

CREATE POLICY "owner" ON projects      FOR ALL USING (auth.uid() = user_id);
CREATE POLICY "owner" ON conversations FOR ALL USING (auth.uid() = user_id);
CREATE POLICY "owner" ON agent_context FOR ALL USING (
  EXISTS (SELECT 1 FROM projects p WHERE p.id = agent_context.project_id AND p.user_id = auth.uid())
);
CREATE POLICY "owner" ON messages FOR ALL USING (
  EXISTS (
    SELECT 1 FROM conversations c
    JOIN projects p ON p.id = c.project_id
    WHERE c.id = messages.conversation_id AND p.user_id = auth.uid()
  )
);

-- Indexes
CREATE INDEX idx_projects_user        ON projects(user_id);
CREATE INDEX idx_conversations_proj   ON conversations(project_id);
CREATE INDEX idx_messages_convo       ON messages(conversation_id, created_at);
CREATE INDEX idx_context_proj         ON agent_context(project_id);
