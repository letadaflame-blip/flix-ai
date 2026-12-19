import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { Octokit } from "@octokit/rest";
import { getCurrentUser } from "@/lib/auth";
import { encryptSecret } from "@/lib/crypto";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

function finish(request: Request, path: string) {
  const response = NextResponse.redirect(new URL(path, request.url));
  response.cookies.set("flix_github_oauth_state", "", { path: "/api/github/callback", maxAge: 0 });
  return response;
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const cookieStore = await cookies();
  const expectedState = cookieStore.get("flix_github_oauth_state")?.value;
  const user = await getCurrentUser();
  if (!user) return finish(request, "/signin");
  if (!state || !expectedState || state !== expectedState) {
    return finish(request, "/dashboard/settings?error=github_state");
  }
  if (url.searchParams.has("error")) {
    return finish(request, "/dashboard/settings?error=github_denied");
  }
  if (!code || !process.env.GITHUB_CLIENT_ID || !process.env.GITHUB_CLIENT_SECRET) {
    return finish(request, "/dashboard/settings?error=github_not_configured");
  }
  if (!process.env.NEXT_PUBLIC_SITE_URL) {
    return finish(request, "/dashboard/settings?error=github_not_configured");
  }

  try {
    const tokenResponse = await fetch("https://github.com/login/oauth/access_token", {
      method: "POST",
      headers: { Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify({
        client_id: process.env.GITHUB_CLIENT_ID,
        client_secret: process.env.GITHUB_CLIENT_SECRET,
        code,
        redirect_uri: new URL("/api/github/callback", process.env.NEXT_PUBLIC_SITE_URL).toString(),
      }),
      cache: "no-store",
    });
    if (!tokenResponse.ok) return finish(request, "/dashboard/settings?error=github_exchange");
    const tokenData = await tokenResponse.json() as { access_token?: string; scope?: string; error?: string };
    if (!tokenData.access_token) return finish(request, "/dashboard/settings?error=github_exchange");

    const octokit = new Octokit({ auth: tokenData.access_token });
    const { data: githubUser } = await octokit.users.getAuthenticated();
    const admin = createSupabaseAdminClient();
    const { error } = await admin.from("github_connections").upsert({
      user_id: user.id,
      github_user_id: githubUser.id,
      github_username: githubUser.login,
      avatar_url: githubUser.avatar_url,
      encrypted_access_token: encryptSecret(tokenData.access_token),
      scopes: (tokenData.scope ?? "").split(",").filter(Boolean),
    });
    if (error) return finish(request, "/dashboard/settings?error=github_store");

    await admin.from("audit_logs").insert({ user_id: user.id, event: "github.connected" });
    return finish(request, "/dashboard/repositories?connected=1");
  } catch {
    return finish(request, "/dashboard/settings?error=github_callback");
  }
}
