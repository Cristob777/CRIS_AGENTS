-- ============================================================
-- Agent OS — Agent Memory + Project Context Enhancement
-- Run this in: Supabase Dashboard → SQL Editor
-- ============================================================

-- AGENT MEMORY — persistent key learnings per agent per project
CREATE TABLE IF NOT EXISTS agent_memory (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID REFERENCES projects(id) ON DELETE CASCADE,
  agent_id   TEXT NOT NULL,
  content    TEXT NOT NULL,
  category   TEXT DEFAULT 'insight' CHECK (category IN ('insight','decision','preference','fact','risk')),
  created_at TIMESTAMPTZ DEFAULT now()
);

-- RLS
ALTER TABLE agent_memory ENABLE ROW LEVEL SECURITY;

CREATE POLICY "owner" ON agent_memory FOR ALL USING (
  EXISTS (SELECT 1 FROM projects p WHERE p.id = agent_memory.project_id AND p.user_id = auth.uid())
);

-- Indexes
CREATE INDEX idx_memory_proj_agent ON agent_memory(project_id, agent_id);
CREATE INDEX idx_memory_created    ON agent_memory(created_at DESC);
