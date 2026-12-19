import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { getGitHubClient, getGitHubToken } from "@/lib/github";
import { enforceRateLimit } from "@/lib/http";
import { extractTextLogs } from "@/lib/zip-logs";

const repoPart = z.string().regex(/^[A-Za-z0-9_.-]{1,100}$/);
const idPart = z.coerce.number().int().positive().safe();

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const owner = repoPart.safeParse(params.get("owner"));
  const repo = repoPart.safeParse(params.get("repo"));
  const runId = idPart.safeParse(params.get("run_id"));
  const jobIdText = params.get("job_id");
  const jobId = jobIdText ? idPart.safeParse(jobIdText) : null;
  if (!owner.success || !repo.success || !runId.success || (jobId && !jobId.success)) {
    return NextResponse.json({ error: "Workflow run details are invalid." }, { status: 400 });
  }

  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    if (!(await enforceRateLimit(`github-logs:${user.id}`, 20, 60))) {
      return NextResponse.json({ error: "Too many log requests. Try again shortly." }, { status: 429 });
    }
    const [octokit, token] = await Promise.all([
      getGitHubClient(user.id),
      getGitHubToken(user.id),
    ]);
    if (!octokit || !token) return NextResponse.json({ error: "Connect GitHub to view workflow logs." }, { status: 409 });

    const { data: jobList } = await octokit.actions.listJobsForWorkflowRun({
      owner: owner.data, repo: repo.data, run_id: runId.data, per_page: 100,
    });
    const jobs = jobList.jobs.map((job) => ({
      id: job.id,
      name: job.name,
      status: job.status,
      conclusion: job.conclusion,
      started_at: job.started_at,
      completed_at: job.completed_at,
    }));
    if (!jobId) return NextResponse.json({ jobs });

    if (!jobs.some((job) => job.id === jobId.data)) {
      return NextResponse.json({ error: "That job is not part of this workflow run." }, { status: 404 });
    }
    const logUrl = new URL(
      `https://api.github.com/repos/${encodeURIComponent(owner.data)}/${encodeURIComponent(repo.data)}/actions/jobs/${jobId.data}/logs`,
    );
    const download = await fetch(logUrl, {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
      },
      redirect: "manual",
      cache: "no-store",
      signal: AbortSignal.timeout(20_000),
    });
    const location = download.headers.get("location");
    if (download.status !== 302 || !location) {
      return NextResponse.json({ error: "GitHub has no downloadable logs for this job yet." }, { status: 409 });
    }
    const signedUrl = new URL(location);
    if (
      signedUrl.protocol !== "https:" ||
      signedUrl.username ||
      signedUrl.password ||
      !signedUrl.hostname.endsWith(".blob.core.windows.net")
    ) {
      return NextResponse.json({ error: "GitHub returned an invalid log download URL." }, { status: 502 });
    }
    const logResponse = await fetch(signedUrl, {
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(30_000),
    });
    if (!logResponse.ok) return NextResponse.json({ error: "GitHub log download failed." }, { status: 502 });
    const declaredLength = Number(logResponse.headers.get("content-length") ?? 0);
    if (declaredLength > 20 * 1024 * 1024) {
      return NextResponse.json({ error: "Log archive exceeds the download limit." }, { status: 413 });
    }
    if (!logResponse.body) return NextResponse.json({ error: "GitHub returned an empty log archive." }, { status: 502 });
    const reader = logResponse.body.getReader();
    const chunks: Uint8Array[] = [];
    let totalSize = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalSize += value.byteLength;
      if (totalSize > 20 * 1024 * 1024) {
        await reader.cancel();
        return NextResponse.json({ error: "Log archive exceeds the download limit." }, { status: 413 });
      }
      chunks.push(value);
    }
    const archive = Buffer.concat(chunks.map((chunk) => Buffer.from(chunk)), totalSize);
    const logs = extractTextLogs(archive);
    return NextResponse.json({ jobs, logs });
  } catch {
    return NextResponse.json({ error: "Unable to retrieve workflow job logs from GitHub." }, { status: 502 });
  }
}
