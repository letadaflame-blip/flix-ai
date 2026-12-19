import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { getGitHubClient } from "@/lib/github";
import { assertSameOrigin, enforceRateLimit } from "@/lib/http";

const dispatchSchema = z.object({
  owner: z.string().regex(/^[A-Za-z0-9_.-]{1,100}$/),
  repo: z.string().regex(/^[A-Za-z0-9_.-]{1,100}$/),
  workflow: z.string().regex(/^[A-Za-z0-9_.-]+\.ya?ml$/i),
  ref: z.string().min(1).max(255).regex(/^[A-Za-z0-9_./-]+$/),
}).strict();

export async function POST(request: Request) {
  if (!assertSameOrigin(request)) return NextResponse.json({ error: "Request origin could not be verified." }, { status: 403 });
  let input: z.infer<typeof dispatchSchema>;
  try { input = dispatchSchema.parse(await request.json()); }
  catch { return NextResponse.json({ error: "Workflow dispatch details are invalid." }, { status: 400 }); }
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    if (!(await enforceRateLimit(`github-dispatch:${user.id}`, 10, 60))) {
      return NextResponse.json({ error: "Too many workflow dispatch requests." }, { status: 429 });
    }
    const octokit = await getGitHubClient(user.id);
    if (!octokit) return NextResponse.json({ error: "Connect GitHub before starting a workflow." }, { status: 409 });
    await octokit.actions.createWorkflowDispatch({
      owner: input.owner, repo: input.repo, workflow_id: input.workflow, ref: input.ref,
    });
    const admin = (await import("@/lib/supabase/admin")).createSupabaseAdminClient();
    await admin.from("workflow_activity").insert({
      user_id: user.id,
      repository_full_name: `${input.owner}/${input.repo}`,
      workflow_path: `.github/workflows/${input.workflow}`,
      action: "dispatched",
    });
    await admin.from("audit_logs").insert({
      user_id: user.id, event: "workflow.dispatched",
      metadata: { repository: `${input.owner}/${input.repo}`, workflow: input.workflow, ref: input.ref },
    });
    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: "GitHub could not start this workflow. Check its workflow_dispatch trigger and repository permissions." }, { status: 502 });
  }
}
