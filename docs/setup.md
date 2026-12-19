# FLIX AI setup

## Requirements

Node.js 20.9+, npm, a Supabase project, a GitHub OAuth App, and an OpenAI-compatible AI provider.

## Local development

1. Copy `.env.example` to `.env.local`.
2. Review `supabase/migrations/202612190001_initial_schema.sql` before provisioning a database. This migration was reconstructed from recovered API contracts and documentation; it has not been applied to any database.
3. Configure Supabase Auth URL/redirect settings and email confirmation (see below).
4. Run `npm install` and `npm run dev`, then visit `http://localhost:3000`.

## Environment

| Variable | Purpose |
|---|---|
| `NEXT_PUBLIC_SITE_URL` | Canonical public app URL, such as `http://localhost:3000`. |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL. |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase publishable key; RLS must remain enabled. |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only Supabase key. Do not expose it to client code. |
| `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` | GitHub OAuth credentials. |
| `AI_API_KEY`, `AI_MODEL` | Secret key and model name for the AI provider. |
| `AI_PROVIDER` | Set to `openai-compatible`. |
| `AI_BASE_URL` | Optional compatible provider base URL; defaults to OpenAI. |
| `ENCRYPTION_KEY` | AES-256 key encoded as 64 hex characters; `openssl rand -hex 32` generates one. Back it up: existing GitHub tokens depend on it. |
| `ADMIN_EMAILS` | Comma-separated server-side administrator allowlist. |

Production secrets belong in the host's secret manager, never in the repository. `.env.example` contains placeholders.

## Supabase

The reconstructed SQL migration creates profiles, encrypted GitHub connections, AI conversations/messages, workflow projects/activity, audit logs, credits, rate-limit buckets, admin-controlled initial credit settings, and owner-scoped RLS policies. It also creates the database functions used by the API for atomic credit consumption/refunds and rate limiting. Review its assumptions in `docs/reconstruction.md` before applying it anywhere. It has not been applied to a hosted project. Set the Supabase site URL to `NEXT_PUBLIC_SITE_URL`, allow `${NEXT_PUBLIC_SITE_URL}/auth/callback`, enable email confirmations, and configure production SMTP.

## GitHub OAuth

Create a GitHub OAuth App with callback `${NEXT_PUBLIC_SITE_URL}/api/github/callback`. FLIX requests `read:user` and `repo` so it can list private repositories and commit workflow files. The OAuth `repo` scope is broad; use a GitHub App with repository-scoped permissions before broad public production. OAuth state is random, session-bound, short-lived, and held in a secure HTTP-only cookie. Tokens are AES-256-GCM encrypted before database storage.

## AI provider and credits

Set `AI_PROVIDER=openai-compatible`, `AI_MODEL`, and `AI_API_KEY`. For another compatible service, set `AI_BASE_URL`. AI requests run only on the server, use per-account database-backed rate limits, and charge an atomic credit balance. The migration initializes a 20-credit balance by default; administrators can set future-account defaults and update individual balances. There is no unlimited-use promise.

## Dashboard features

The workflow file manager loads, edits, compares, validates, and commits YAML with an explicit overwrite confirmation and optimistic file-SHA check. The run monitor displays GitHub-reported job status and retrieves job logs from GitHub's signed download archive; the server caps archive/log sizes and redacts common credential patterns. Chat history is stored per user and restored through owner-filtered server queries. The admin dashboard provides aggregate counts, paginated account records, per-account AI/workflow/audit history, suspension controls, individual credit adjustment, and the non-secret default AI-credit setting. Admin authorization is enforced on each server endpoint using `ADMIN_EMAILS`.

## Deploy

Deploy to Render, Vercel, or another Node.js host supporting Next.js. Use `npm run build` and `npm start` (or the provider's Next.js preset), configure all environment variables, apply the database migration, and update the Supabase redirect URL and GitHub OAuth callback to the production HTTPS domain. FLIX AI has not been deployed.

## Validation

Run `npm run lint`, `npm run typecheck`, `npm test`, `npm audit`, and `npm run build`. Tests cover workflow YAML/path validation, reconstructed page rendering, and static migration policy invariants. They do not execute SQL against a local or hosted PostgreSQL instance. Live auth and GitHub API integration tests need configured credentials.
