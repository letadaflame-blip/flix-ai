import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";

const migration = readFileSync(
  resolve(process.cwd(), "supabase/migrations/202612190001_initial_schema.sql"),
  "utf8",
);

test("every application table has row-level security enabled", () => {
  const tables = [
    "profiles",
    "github_connections",
    "ai_conversations",
    "ai_messages",
    "workflow_projects",
    "workflow_activity",
    "audit_logs",
    "ai_credit_accounts",
    "ai_usage",
    "platform_settings",
    "rate_limit_buckets",
  ];

  for (const table of tables) {
    assert.match(
      migration,
      new RegExp(`alter table public\\.${table} enable row level security`, "i"),
      `${table} must have RLS enabled`,
    );
    assert.match(
      migration,
      new RegExp(`alter table public\\.${table} force row level security`, "i"),
      `${table} must enforce RLS for its owner`,
    );
  }
});

test("user-owned records use auth.uid() policies and sensitive tables have no client policies", () => {
  for (const table of [
    "profiles",
    "ai_conversations",
    "ai_messages",
    "workflow_projects",
    "workflow_activity",
    "audit_logs",
    "ai_credit_accounts",
    "ai_usage",
  ]) {
    assert.match(migration, new RegExp(`on public\\.${table} for (?:select|insert|update|delete)[\\s\\S]*?auth\\.uid\\(\\)`, "i"));
  }

  for (const table of ["github_connections", "platform_settings", "rate_limit_buckets"]) {
    assert.doesNotMatch(migration, new RegExp(`create policy [^;]*on public\\.${table}\\b`, "i"));
  }
  assert.match(migration, /public\.is_current_user_active\(\)/);
  assert.match(migration, /revoke all on function public\.is_current_user_active\(\) from public, anon/i);
  assert.match(migration, /grant execute on function public\.is_current_user_active\(\) to authenticated/i);
});

test("credit and rate-limit RPCs are unavailable to browser roles", () => {
  for (const signature of [
    "public.consume_ai_credit(uuid)",
    "public.restore_ai_credit(uuid)",
    "public.consume_rate_limit(text, integer, integer)",
  ]) {
    const escaped = signature.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    assert.match(migration, new RegExp(`revoke all on function ${escaped} from public, anon, authenticated`, "i"));
    assert.match(migration, new RegExp(`grant execute on function ${escaped} to service_role`, "i"));
  }
});

test("workflow_projects has no browser DML privileges or DML policies", () => {
  assert.doesNotMatch(
    migration,
    /create policy "[^"]+"[\s\S]*?on public\.workflow_projects for (?:insert|update|delete)/i,
  );
  const revokeBlock = migration.match(
    /revoke all on table([\s\S]*?)from public, anon, authenticated;/i,
  );
  assert.ok(revokeBlock, "workflow_projects must be revoked from browser roles");
  assert.match(revokeBlock[1], /public\.workflow_projects/);

  const grantBlock = migration.match(
    /grant select on table([\s\S]*?)to authenticated;/i,
  );
  assert.ok(grantBlock, "authenticated users must have an explicit select-only grant");
  assert.match(grantBlock[1], /public\.workflow_projects/);
  assert.doesNotMatch(migration, /grant (?:insert|update|delete|all)[^;]*workflow_projects[^;]*to authenticated/i);
});
