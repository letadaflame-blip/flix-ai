# Reconstruction notes

The original recovered archive contained 45 files but omitted the root App
Router layout, landing page, `DashboardWorkspace`, the documented migration,
and its tests. The following additions were reconstructed from the API route
contracts, `docs/setup.md`, and the previous requirements export:

- `src/app/layout.tsx` and `src/app/globals.css`: app metadata, shared dark
  styling, responsive landing/auth/dashboard presentation.
- `src/app/page.tsx`: responsive FLIX AI landing page with navigation,
  documented feature descriptions, security notes, FAQ, and auth links.
- `src/components/dashboard-workspace.tsx`: views backed by the existing API
  routes for chat/history, generation, GitHub repositories, workflow files,
  Actions runs and logs, activity, settings, and admin tasks.
- `src/app/api/admin/users/[userId]/route.ts`: admin-only account history
  endpoint for the existing admin dashboard documentation.
- `supabase/migrations/202612190001_initial_schema.sql`: inferred table shapes,
  relations, indexes, profile/credit initialization, API RPCs, grants, and RLS.
- `tests/reconstructed-ui.test.tsx`, `tests/api-security-contracts.test.ts`,
  and `tests/migration-security.test.ts`: server-render checks and static
  application-route and migration policy assertions.

## Schema and policy assumptions

- Supabase Auth `auth.users` is the identity source; profile and credit rows are
  created for new users and backfilled for existing Auth users.
- `workflow_projects` is included because it is named in the recovered setup
  documentation, although the recovered routes do not currently use it and no
  secure server route implements workflow-project CRUD. The table is therefore
  read-only for browser-authenticated users and fully writable only by the
  server-only `service_role`.
- Browser-authenticated users receive only owner-scoped reads for
  `workflow_projects`; direct insert, update, and delete policies and privileges
  are intentionally absent. This minimizes access because no dashboard/browser
  feature currently requires direct writes.
- Owner-scoped RLS policies also check `is_current_user_active()`, so accounts
  suspended through the admin endpoint lose direct authenticated-table access.
- GitHub connection tokens, platform settings, and rate-limit buckets have no
  authenticated-user policies. The service role can access them and must never
  be exposed to browser code.
- Credit and rate-limit functions are executable only by `service_role`.
  Initial and future-account credit defaults are 20 unless changed through the
  admin settings endpoint.
- Supabase roles, Auth schema, and `service_role` bypass-RLS behavior are
  assumed to be the standard Supabase configuration.

The migration has not been applied or tested against a PostgreSQL/Supabase
instance. Static tests do not prove runtime RLS behavior. Review the SQL against
the target Supabase version and run isolated database tests before applying it
to any hosted project.

The tests are focused contract checks, not end-to-end coverage. They do not
exercise live authentication, external GitHub or AI-provider calls, or
database authorization at runtime.

## Feature boundaries

The dashboard uses live API routes and shows returned errors rather than
substituting sample repositories, runs, logs, or users. GitHub OAuth requires
configured credentials and the current OAuth app's broad `repo` scope.
Provider-backed AI, authenticated data access, and database policies require
configured services; the local tests do not exercise those external systems.
The admin detail view shows the most recent 50 records returned by each
existing admin query.
