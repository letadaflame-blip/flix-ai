# FLIX AI

FLIX AI helps users build, review, and manage GitHub Actions workflows using
their own GitHub account. The application uses Next.js, Supabase Auth and
PostgreSQL, GitHub's API, and a configurable OpenAI-compatible provider.

## Reconstructed source

The original archive omitted the App Router root, landing page, dashboard
workspace, migration, and original tests. Those files have been reconstructed
from the recovered API contracts, setup documentation, and the previous project
requirements. `src/app/globals.css`, the admin account-detail route, and tests
were also added to support those reconstructed features.

The schema and UI are local reconstructions, not recovered original source.
Migration assumptions and security boundaries are documented in
[`docs/reconstruction.md`](docs/reconstruction.md). The migration has not been
applied to any database.

## Requirements

- Node.js 20.9 or newer
- npm
- Supabase project credentials
- GitHub OAuth App credentials
- An OpenAI-compatible AI provider, if using AI generation

## Local setup

1. Copy `.env.example` to `.env.local` and fill in the values for your own
   services. Never commit `.env.local` or production credentials.
2. Review `supabase/migrations/202612190001_initial_schema.sql`. It is
   reconstructed from the API code and must be reviewed before applying it to
   any database. It has not been applied to a hosted Supabase project.
3. Install dependencies with `npm install`.
4. Configure Supabase Auth URLs and the GitHub OAuth callback as described in
   [`docs/setup.md`](docs/setup.md).
5. After configuring the required local services, run `npm run dev` and open
   `http://localhost:3000`.

See [`docs/setup.md`](docs/setup.md) for environment variable descriptions,
OAuth configuration, and the recovered API behavior.

## Available checks

- `npm run lint`
- `npm run typecheck`
- `npm test`
- `npm audit`
- `npm run build`

Tests cover workflow validation, the reconstructed landing and dashboard
rendering, and migration policy invariants. They do not replace integration
tests against a configured Supabase project, GitHub OAuth account, or AI
provider.

## Security notes

GitHub access tokens are encrypted server-side using `ENCRYPTION_KEY`.
`SUPABASE_SERVICE_ROLE_KEY`, OAuth secrets, and AI provider keys must remain
server-only. Configure `ADMIN_EMAILS` with the intended administrator
allowlist. The migration grants authenticated users only owner-scoped reads,
with server-only writes for sensitive tables. Review the migration and broad
GitHub OAuth `repo` scope before production use.
