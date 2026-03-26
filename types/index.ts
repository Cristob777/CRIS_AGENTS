export type AgentId = 'strategy' | 'code' | 'market' | 'marketing' | 'finance' | 'prompts' | 'cybersecurity' | 'legal' | 'tokenizer' | 'research'

export type ProjectStatus = 'active' | 'paused' | 'archived'

export type MessageRole = 'user' | 'assistant'

// ── DB entities ───────────────────────────────────────────────
export interface Project {
  id:             string
  user_id:        string
  name:           string
  description:    string | null
  niche:          string | null
  business_model: string | null
  status:         ProjectStatus
  created_at:     string
  updated_at:     string
}

export interface Conversation {
  id:         string
  user_id:    string
  project_id: string
  agent_id:   AgentId
  created_at: string
  updated_at: string
}

export interface Message {
  id:              string
  conversation_id: string
  role:            MessageRole
  content:         string
  created_at:      string
}

export interface AgentContext {
  id:         string
  project_id: string
  agent_id:   AgentId
  content:    string
  updated_at: string
}

export type MemoryCategory = 'insight' | 'decision' | 'preference' | 'fact' | 'risk'

export interface AgentMemory {
  id:         string
  project_id: string
  agent_id:   AgentId
  content:    string
  category:   MemoryCategory
  created_at: string
}

// ── UI types ──────────────────────────────────────────────────
export interface AgentDef {
  id:     AgentId
  name:   string
  title:  string
  emoji:  string
  color:  string
  glow:   string
  border: string
  system: string
}

export interface ChatMessage {
  id:        string
  role:      MessageRole
  content:   string
  ts:        number
  streaming?: boolean
}

// ── API payloads ──────────────────────────────────────────────
export interface ChatRequest {
  project_id: string
  agent_id:   AgentId
  message:    string
}

export interface CreateProjectInput {
  name:           string
  description?:   string
  niche?:         string
  business_model?: string
}
