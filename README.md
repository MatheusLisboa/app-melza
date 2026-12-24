# Melza

App de finanças pessoais e compartilhadas (workspaces) — Next.js 15, React 19, Supabase, PWA.

## Setup rápido

```bash
cp .env.local.example .env.local
# Preencha NEXT_PUBLIC_SUPABASE_URL e NEXT_PUBLIC_SUPABASE_ANON_KEY
# IA (chat + categorização): GROQ_API_KEY — grátis em console.groq.com
# Opcional: OPENAI_API_KEY, AI_PROVIDER=groq|openai|auto, SUPABASE_SERVICE_ROLE_KEY

npm install
npm run dev
```

Abra [http://localhost:3000](http://localhost:3000).

## Stack

- **App:** Next.js 15 (App Router) + React 19 + TypeScript + Tailwind
- **Node:** 22+ (CI usa 24)
- **Dados / auth:** Supabase (Postgres, Auth, Storage, RLS)
- **IA:** Groq por padrão (`@ai-sdk/groq`); OpenAI opcional via `AI_PROVIDER`
- **UI:** Design System Melza (preto / branco / prata)

## O que o app faz

- Workspaces `PERSONAL` | `COUPLE` | `FAMILY` | `SHARED`
- Contas, cartões, lançamentos, faturas por ciclo, empréstimos
- **Contas fixas** (`/subscriptions`): energia, água, IPVA/IPTU parcelados, assinaturas e receitas fixas; valor fixo ou estimado pela média, vencimento por mês, "Paguei" gera o lançamento
- **Calendário** (`/calendar`), **Orçamentos** por categoria (`/budgets`), **Metas / caixinhas** (`/goals`)
- Previsão do saldo até o fim do mês no dashboard; modo discreto (esconde valores)
- **Entre Nós** (acerto entre membros no workspace compartilhado)
- Relatórios com gráficos e resumo mensal por IA, importação Nubank (PDF), prévia / PDF da fatura
- Chat IA (`/chat`): consulta saldos/limites/faturas, criar lançamento, pagar fatura, etc.
- Escanear boleto / conta / nota fiscal pela câmera no "Novo lançamento" (IA com visão)
- Tema claro/escuro, PWA, perfil com avatar

## Supabase

1. Crie o projeto e habilite Auth (Email + Google)
2. Redirect URLs: `http://localhost:3000/auth/callback` e `…/reset-password`
3. SQL — detalhes e ordem em [`supabase/README.md`](supabase/README.md)

| Situação | Migrations |
|----------|------------|
| Banco **novo** | `001_initial_schema.sql` (+ `005`…`008` se não estiverem no 001) |
| Ainda tem `families` | `004_migrate_families_complete.sql` (ver README do Supabase) |
| Já em workspaces | garantir `005` → … → `013`, depois **`014_security_hardening.sql`**, **`015_ai_pending_writes_and_rate_limits.sql`** e **`016_contas_fixas_budgets_goals.sql`** |

Bucket de Storage `avatars` (público de leitura) é necessário para foto de perfil — ver nota em `008_avatar_url.sql`.

## IA

| Variável | Uso |
|----------|-----|
| `GROQ_API_KEY` | Padrão — chat + categorização |
| `OPENAI_API_KEY` | Alternativa / fallback com `AI_PROVIDER=auto` |
| `AI_PROVIDER` | `groq` (padrão) · `openai` · `proxy` · `auto` (proxy → Groq → OpenAI) |
| `AI_BASE_URL` | Proxy compatível com OpenAI (LiteLLM, OpenRouter, Ollama…), ex.: `https://meu-proxy.com/v1` |
| `AI_API_KEY` | Chave do proxy (enviada como `Authorization: Bearer`) |
| `AI_MODEL_CHAT` | Modelo do chat, resumo e leitura de PDF (obrigatório no proxy) |
| `AI_MODEL_FAST` | Modelo barato para categorizar (padrão: o do chat) |
| `AI_MODEL_VISION` | Modelo com visão para escanear boletos (padrão: `AI_MODEL_FAST`) |
| `AI_STRUCTURED_OUTPUTS` | `true` se o proxy suporta `json_schema` (senão usa JSON mode) |
| `AI_TEMPERATURE` | `off` para nunca enviar temperature (Claude já é detectado pelo nome) |

O chat usa tools (dados reais do workspace). Groq é rápido e gratuito, mas multi-turno + tools pode falhar às vezes; OpenAI/Gemini tendem a ser mais estáveis.

## Scripts

| Comando | Uso |
|---------|-----|
| `npm run dev` | Dev server |
| `npm run build` | Build produção |
| `npm run start` | Serve build |
| `npm run lint` | ESLint (zero warnings) |
| `npm run typecheck` | `tsc --noEmit` |
| `npm test` | Testes unitários (vitest) |
| `npm run test:watch` | Vitest em watch |

## Domínio (workspaces)

- Todo usuário ganha `PERSONAL` no signup
- Multi-membership + switcher + cookie `active_workspace_id`
- Onboarding opcional (continuar sozinho ou criar compartilhado)
- Arquitetura: [`docs/architecture-workspace.md`](docs/architecture-workspace.md)

## Produção

- Checklist: [`docs/SMOKE_CHECKLIST.md`](docs/SMOKE_CHECKLIST.md)
- CI: GitHub Actions (`.github/workflows/ci.yml`)
- Headers / PWA / agendamento: `vercel.json` (Vercel Schedules `push-reminders`, 9h em `America/Sao_Paulo`, autenticado com `Authorization: Bearer $CRON_SECRET`)
- Datas de "hoje" no servidor usam `todayISO()` / `appToday()` (`src/lib/utils/format.ts`) — a Vercel roda em UTC
- Rate limit e prévias do chat IA ficam no Postgres (migration `015`); rate limit compartilhado exige `SUPABASE_SERVICE_ROLE_KEY`
- LGPD: export/delete em Configurações; páginas `/privacy` e `/terms`
- Variáveis na Vercel: mesmas do `.env.local.example` (obrigatório `GROQ_API_KEY` se o chat for usado)

## PWA

Manifest + service worker + ícones em `public/icons/`. No celular (HTTPS/localhost): Adicionar à tela inicial.
