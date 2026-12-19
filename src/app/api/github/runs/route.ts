import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { getGitHubClient } from "@/lib/github";

const part = z.string().regex(/^[A-Za-z0-9_.-]{1,100}$/);

export async function GET(request: Request) {
  const url = new URL(request.url);
  const owner = part.safeParse(url.searchParams.get("owner"));
  const repo = part.safeParse(url.searchParams.get("repo"));
  if (!owner.success || !repo.success) return NextResponse.json({ error: "A valid repository is required." }, { status: 400 });
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    const octokit = await getGitHubClient(user.id);
    if (!octokit) return NextResponse.json({ error: "Connect GitHub to view workflow runs." }, { status: 409 });
    const { data } = await octokit.actions.listWorkflowRunsForRepo({
      owner: owner.data, repo: repo.data, per_page: 25,
    });
    return NextResponse.json({
      runs: data.workflow_runs.map((run) => ({
        id: run.id,
        name: run.name,
        run_number: run.run_number,
        status: run.status,
        conclusion: run.conclusion,
        branch: run.head_branch,
        html_url: run.html_url,
        created_at: run.created_at,
        updated_at: run.updated_at,
        head_sha: run.head_sha,
      })),
    });
  } catch {
    return NextResponse.json({ error: "Unable to retrieve workflow runs from GitHub." }, { status: 502 });
  }
}
