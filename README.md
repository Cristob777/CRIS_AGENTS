# AgentOS — Tu Equipo Privado de IA

> Un solo founder. Nueve agentes especializados. Contexto compartido. Cero overhead de equipo.

---

## Qué es esto

AgentOS es un sistema operativo personal para founders que funciona como un equipo de expertos disponible 24/7. En lugar de abrir ChatGPT y empezar desde cero cada vez, tienes un equipo de agentes especializados que conocen tus proyectos, comparten contexto entre sí, y trabajan en conjunto para ayudarte a tomar decisiones, escribir código, investigar mercados, proteger tu producto y ejecutar.

No es un chatbot genérico. Es un equipo con roles definidos, memoria por proyecto, y flujo de información entre agentes.

---

## El problema que resuelve

Un founder solo enfrenta el mismo problema siempre: **demasiadas áreas que atender, demasiado poco tiempo, y ningún equipo que lo respalde.**

Para tomar una sola decisión de producto necesitas pensar como estratega, investigador de mercado, ingeniero, abogado, y financiero al mismo tiempo. Contratar consultores para cada área cuesta €150–500/hora. Usar un chatbot genérico significa empezar desde cero en cada conversación, sin contexto, sin especialización, sin continuidad.

AgentOS resuelve esto con nueve agentes especializados que:
- Conocen tu proyecto desde la primera sesión
- Comparten sus outputs entre sí automáticamente
- Mantienen memoria de conversaciones anteriores
- Trabajan en conjunto sin que tengas que copiar y pegar contexto

**Evidencia de productividad:** Un experimento controlado del MIT con 453 profesionales (Noy & Zhang, *Science* 2023) demostró que el acceso a IA especializada reduce el tiempo de tareas un 40% y aumenta la calidad del output un 18%. Los sistemas multi-agente especializados superan consistentemente a los modelos de un solo agente (Agent S2, arXiv 2025).

---

## El equipo de agentes

| Agente | Rol | Qué hace por ti |
|--------|-----|-----------------|
| ♟ **Strategy** | Chief of Strategy | Valida ideas, decide go/no-go, prioriza la semana |
| ⌨ **Code** | Full-Stack Engineer | Arquitectura, código production-ready, debugging |
| ◎ **Market** | Market Researcher | ICP, competidores, benchmarks de pricing |
| ◈ **Marketing** | Growth & Content | Copy, outreach, GTM, lanzamientos |
| ◆ **Finance** | Financial Analyst | Revenue models, unit economics, proyecciones |
| ◉ **Prompts** | Prompt Engineer | Diseño de prompts, frameworks de agentes IA |
| ⬡ **Security** | Cybersecurity Engineer | Threat models, auditoría, hardening de infra |
| ⚖ **Legal** | Legal Advisor | Contratos, GDPR, IP, estructura en Irlanda |
| ⟡ **Tokenizer** | Token Optimizer | Eficiencia de API, costos a escala, routing de modelos |

### Cómo fluye el contexto

Cada agente lee lo que generaron los demás antes de responder. Si Market define el ICP, Finance lo usa para proyectar revenue. Si Code arquitecta la solución, Security la audita automáticamente. No tienes que explicar el contexto cada vez.

```
Strategy define el proyecto
  → Market investiga el espacio
      → Finance modela los números
          → Strategy decide go/no-go
              → Code arquitecta la solución
                  → Security audita el stack
                      → Marketing prepara el lanzamiento
                          → Legal protege todo
```

---

## Stack técnico

```
Frontend:   Next.js 14 App Router + TypeScript + Tailwind CSS
Backend:    Supabase (Postgres + Auth + Row Level Security)
AI:         Anthropic Claude claude-sonnet-4-20250514 (streaming)
Deploy:     Vercel (frontend) + Supabase (backend)
Auth:       Magic link (sin contraseñas)
```

---

## Setup en 15 minutos

### 1. Clonar e instalar

```bash
git clone https://github.com/tu-usuario/agent-os
cd agent-os
npm install
```

### 2. Configurar variables de entorno

```bash
cp .env.local.example .env.local
```

Editar `.env.local` con:
- `NEXT_PUBLIC_SUPABASE_URL` — de Supabase Dashboard → Settings → API
- `NEXT_PUBLIC_SUPABASE_ANON_KEY` — mismo lugar
- `ANTHROPIC_API_KEY` — de console.anthropic.com
- `NEXT_PUBLIC_SITE_URL` — `http://localhost:3000` en dev

### 3. Crear el schema en Supabase

1. Ve a [supabase.com](https://supabase.com) → tu proyecto → SQL Editor
2. Copia y ejecuta el contenido de `supabase/migrations/001_schema.sql`
3. Verifica que las tablas `projects`, `conversations`, `messages`, `agent_context` existen

### 4. Configurar auth redirect en Supabase

En Supabase Dashboard → Authentication → URL Configuration:
- Site URL: `http://localhost:3000`
- Redirect URLs: `http://localhost:3000/auth/callback`

### 5. Correr en desarrollo

```bash
npm run dev
```

Abre `http://localhost:3000` → te pide email → recibes magic link → dentro.

---

## Deploy a producción (Vercel)

```bash
# Instalar Vercel CLI
npm i -g vercel

# Deploy
vercel

# Agregar variables de entorno en Vercel Dashboard
# o via CLI:
vercel env add ANTHROPIC_API_KEY
vercel env add NEXT_PUBLIC_SUPABASE_URL
vercel env add NEXT_PUBLIC_SUPABASE_ANON_KEY
vercel env add NEXT_PUBLIC_SITE_URL
```

Actualizar en Supabase → Authentication → URL Configuration con tu URL de producción.

---

## Estructura del proyecto

```
agent-os/
├── app/
│   ├── (auth)/login/          # Login con magic link
│   ├── (app)/                 # App principal (protegida por auth)
│   │   └── page.tsx           # Chat UI con todos los agentes
│   ├── api/
│   │   ├── agents/chat/       # Streaming endpoint (Anthropic)
│   │   └── projects/          # CRUD de proyectos
│   └── auth/callback/         # Handler de magic link
├── components/
│   └── AgentChat.tsx          # Componente principal del chat
├── lib/
│   ├── agents.ts              # Definiciones + system prompts de los 9 agentes
│   └── supabase/              # Clients browser/server
├── types/index.ts             # Todos los tipos TypeScript
└── supabase/migrations/       # Schema SQL
```

---

## Agregar un agente nuevo

1. Añadir el ID en `types/index.ts`:
```typescript
export type AgentId = '...' | 'nuevo-agente'
```

2. Añadir la definición en `lib/agents.ts`:
```typescript
nuevo_agente: {
  id: 'nuevo-agente',
  name: 'Nombre',
  title: 'Título',
  emoji: '◐',
  color: '#hex',
  glow: 'rgba(r,g,b,0.13)',
  border: 'rgba(r,g,b,0.3)',
  system: `Tu system prompt aquí...`,
}
```

3. Añadir starters en `STARTERS`:
```typescript
'nuevo-agente': ['Pregunta 1', 'Pregunta 2', 'Pregunta 3'],
```

4. Actualizar el enum en `app/api/agents/chat/route.ts`.

Sin tocar nada más — el UI lo recoge automáticamente.

---

## Roadmap

- [ ] Memoria persistente cross-session por agente
- [ ] Agente de Research con web search en tiempo real
- [ ] Agente de Ops / Automatizaciones (n8n, Make)
- [ ] Agente de Data / Analytics
- [ ] Project switcher con múltiples proyectos simultáneos
- [ ] Export de conversaciones a PDF/Markdown
- [ ] Modo offline con modelos locales (Ollama)

---

## Licencia

Privado — uso personal del founder. Para convertirlo en producto SaaS, ver `ROADMAP.md`.
