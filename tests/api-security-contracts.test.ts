import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";

function source(path: string) {
  return readFileSync(resolve(process.cwd(), path), "utf8");
}

test("GitHub repository API scopes connection metadata and never selects or returns token columns", () => {
  const route = source("src/app/api/github/repos/route.ts");
  assert.match(route, /\.eq\("user_id", user\.id\)/);
  assert.match(route, /\.select\("github_username,avatar_url,connected_at"\)/);
  assert.doesNotMatch(route, /encrypted_access_token/);
  assert.match(route, /safeAvatarUrl/);
});

test("admin account details require an allowlisted actor and use the requested account ID for every query", () => {
  const route = source("src/app/api/admin/users/[userId]/route.ts");
  assert.match(route, /if \(!actor \|\| !isAdminEmail\(actor\.email\)\)/);
  assert.match(route, /userIdSchema\.safeParse\(params\.userId\)/);
  assert.equal((route.match(/\.eq\("(?:id|user_id)", userId\)/g) ?? []).length, 5);
  assert.match(route, /Cache-Control.*private, no-store/);
});

test("conversation reads are filtered by the authenticated owner", () => {
  const route = source("src/app/api/ai/conversations/route.ts");
  assert.equal((route.match(/\.eq\("user_id", user\.id\)/g) ?? []).length, 3);
  assert.match(route, /\.eq\("conversation_id", conversationId\)/);
});

test("workflow writes require same-origin requests and explicit SHA-matched overwrite confirmation", () => {
  const route = source("src/app/api/github/files/route.ts");
  assert.match(route, /if \(!assertSameOrigin\(request\)\)/);
  assert.match(route, /!input\.confirmOverwrite \|\| input\.existingSha !== existingSha/);
  assert.match(route, /if \(!existingSha && input\.existingSha\)/);
  assert.match(route, /validateWorkflowYaml\(input\.content\)/);
});

test("AI provider JSON failures attempt to restore the charged credit and report restoration status", () => {
  const route = source("src/app/api/ai/generate/route.ts");
  assert.match(route, /payload = await response\.json\(\)/);
  assert.match(route, /The AI provider returned invalid JSON/);
  assert.match(route, /const restoreCredit = async \(\)/);
  assert.match(route, /Credit restoration could not be confirmed/);
});

test("workflow_projects has no application API route or browser DML implementation", () => {
  const sourceFiles = [
    "src/app/api/activity/route.ts",
    "src/app/api/ai/conversations/route.ts",
    "src/app/api/ai/generate/route.ts",
    "src/app/api/github/dispatch/route.ts",
    "src/app/api/github/files/route.ts",
  ];
  for (const path of sourceFiles) {
    assert.doesNotMatch(source(path), /workflow_projects/);
  }
});
