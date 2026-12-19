import "server-only";

import { Octokit } from "@octokit/rest";
import { decryptSecret } from "@/lib/crypto";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export async function getGitHubToken(userId: string) {
  const admin = createSupabaseAdminClient();
  const { data, error } = await admin
    .from("github_connections")
    .select("encrypted_access_token")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw new Error("Unable to load GitHub connection.");
  if (!data) return null;

  return decryptSecret(data.encrypted_access_token);
}

export async function getGitHubClient(userId: string) {
  const token = await getGitHubToken(userId);
  return token ? new Octokit({ auth: token }) : null;
}
