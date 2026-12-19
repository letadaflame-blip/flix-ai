import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { enforceRateLimit } from "@/lib/http";
import { getGitHubClient } from "@/lib/github";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

function safeAvatarUrl(value: string | null) {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.hostname === "avatars.githubusercontent.com"
      ? url.toString()
      : null;
  } catch {
    return null;
  }
}

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    if (!(await enforceRateLimit(`github-repos:${user.id}`, 30, 60))) {
      return NextResponse.json({ error: "Too many repository requests. Try again shortly." }, { status: 429 });
    }
    const admin = createSupabaseAdminClient();
    const [octokit, connectionResult] = await Promise.all([
      getGitHubClient(user.id),
      admin.from("github_connections")
        .select("github_username,avatar_url,connected_at")
        .eq("user_id", user.id)
        .maybeSingle(),
    ]);
    if (connectionResult.error) {
      return NextResponse.json({ error: "Unable to load GitHub connection details." }, { status: 500 });
    }
    if (!octokit || !connectionResult.data) {
      return NextResponse.json({ connected: false, connection: null, repositories: [] });
    }
    const repositories = await octokit.paginate(octokit.repos.listForAuthenticatedUser, {
      visibility: "all",
      affiliation: "owner,collaborator,organization_member",
      sort: "updated",
      per_page: 100,
    });
    return NextResponse.json({
      connected: true,
      connection: {
        github_username: connectionResult.data.github_username,
        avatar_url: safeAvatarUrl(connectionResult.data.avatar_url),
        connected_at: connectionResult.data.connected_at,
      },
      repositories: repositories.map((repo) => ({
        full_name: repo.full_name,
        private: repo.private,
        default_branch: repo.default_branch,
        html_url: repo.html_url,
        description: repo.description,
      })),
    });
  } catch {
    return NextResponse.json({ error: "Unable to load GitHub repositories." }, { status: 500 });
  }
}
