import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { getGitHubClient } from "@/lib/github";
import { assertSameOrigin, enforceRateLimit } from "@/lib/http";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { validateWorkflowYaml, workflowFilePathSchema } from "@/lib/workflows";

const repoPart = z.string().regex(/^[A-Za-z0-9_.-]{1,100}$/);
const commitSchema = z.object({
  owner: repoPart,
  repo: repoPart,
  path: workflowFilePathSchema,
  content: z.string().min(1).max(65_000),
  message: z.string().trim().min(1).max(200),
  confirmOverwrite: z.boolean().default(false),
  existingSha: z.string().optional(),
}).strict();

export async function GET(request: Request) {
  const url = new URL(request.url);
  const owner = repoPart.safeParse(url.searchParams.get("owner"));
  const repo = repoPart.safeParse(url.searchParams.get("repo"));
  if (!owner.success || !repo.success) return NextResponse.json({ error: "A valid repository is required." }, { status: 400 });
  const requestedPath = url.searchParams.get("path");
  if (requestedPath !== null && !workflowFilePathSchema.safeParse(requestedPath).success) {
    return NextResponse.json({ error: "A valid workflow file path is required." }, { status: 400 });
  }
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    const octokit = await getGitHubClient(user.id);
    if (!octokit) return NextResponse.json({ error: "Connect GitHub to browse workflow files." }, { status: 409 });
    const { data } = await octokit.repos.getContent({
      owner: owner.data,
      repo: repo.data,
      path: requestedPath ?? ".github/workflows",
    });
    if (requestedPath && !Array.isArray(data)) {
      if (data.type !== "file" || !("content" in data) || !data.content) {
        return NextResponse.json({ error: "The workflow file could not be read." }, { status: 404 });
      }
      return NextResponse.json({
        path: data.path,
        sha: data.sha,
        content: Buffer.from(data.content, "base64").toString("utf8"),
      });
    }
    const files = Array.isArray(data)
      ? data.filter((entry) => entry.type === "file" && /\.ya?ml$/i.test(entry.name)).map((entry) => entry.path)
      : [];
    return NextResponse.json({ files });
  } catch (caught) {
    if (caught && typeof caught === "object" && "status" in caught && caught.status === 404 && !requestedPath) {
      return NextResponse.json({ files: [] });
    }
    return NextResponse.json({ error: requestedPath ? "Unable to read that workflow file from GitHub." : "Unable to read workflow files from GitHub." }, { status: caught && typeof caught === "object" && "status" in caught && caught.status === 404 ? 404 : 502 });
  }
}

export async function POST(request: Request) {
  if (!assertSameOrigin(request)) return NextResponse.json({ error: "Request origin could not be verified." }, { status: 403 });
  let input: z.infer<typeof commitSchema>;
  try {
    input = commitSchema.parse(await request.json());
  } catch {
    return NextResponse.json({ error: "The workflow file details are invalid." }, { status: 400 });
  }
  const validation = validateWorkflowYaml(input.content);
  if (!validation.valid) return NextResponse.json({ error: validation.error }, { status: 422 });

  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    if (!(await enforceRateLimit(`github-commit:${user.id}`, 12, 60))) {
      return NextResponse.json({ error: "Too many workflow commits. Try again shortly." }, { status: 429 });
    }
    const octokit = await getGitHubClient(user.id);
    if (!octokit) return NextResponse.json({ error: "Connect GitHub before committing files." }, { status: 409 });

    let existingSha: string | undefined;
    try {
      const current = await octokit.repos.getContent({
        owner: input.owner, repo: input.repo, path: input.path,
      });
      if (!Array.isArray(current.data) && "sha" in current.data) existingSha = current.data.sha;
    } catch (caught) {
      if (!(caught && typeof caught === "object" && "status" in caught && caught.status === 404)) {
        return NextResponse.json({ error: "Unable to check the current workflow file." }, { status: 502 });
      }
    }
    if (existingSha && (!input.confirmOverwrite || input.existingSha !== existingSha)) {
      return NextResponse.json({
        error: "This workflow already exists or changed since it was reviewed. Confirm the overwrite against the current version first.",
        requiresConfirmation: true,
        existingSha,
      }, { status: 409 });
    }
    if (!existingSha && input.existingSha) {
      return NextResponse.json({ error: "The workflow changed since review; refresh before committing." }, { status: 409 });
    }

    const { data: repository } = await octokit.repos.get({ owner: input.owner, repo: input.repo });
    const { data: result } = await octokit.repos.createOrUpdateFileContents({
      owner: input.owner,
      repo: input.repo,
      path: input.path,
      message: input.message,
      content: Buffer.from(input.content, "utf8").toString("base64"),
      branch: repository.default_branch,
      ...(existingSha ? { sha: existingSha } : {}),
    });
    const admin = createSupabaseAdminClient();
    const [activityResult, auditResult] = await Promise.all([
      admin.from("workflow_activity").insert({
        user_id: user.id,
        repository_full_name: `${input.owner}/${input.repo}`,
        workflow_path: input.path,
        action: existingSha ? "updated" : "created",
        commit_sha: result.commit.sha,
      }),
      admin.from("audit_logs").insert({
        user_id: user.id,
        event: existingSha ? "workflow.updated" : "workflow.created",
        metadata: { repository: `${input.owner}/${input.repo}`, path: input.path },
      }),
    ]);
    return NextResponse.json({
      success: true,
      commitUrl: result.commit.html_url,
      commitSha: result.commit.sha,
      warning: activityResult.error || auditResult.error ? "The commit succeeded, but FLIX AI could not record all activity details." : undefined,
    });
  } catch {
    return NextResponse.json({ error: "GitHub could not commit this workflow file." }, { status: 502 });
  }
}
