import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser, isAdminEmail } from "@/lib/auth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const userIdSchema = z.string().uuid();

export async function GET(
  _request: Request,
  context: { params: Promise<{ userId: string }> },
) {
  try {
    const actor = await getCurrentUser();
    if (!actor || !isAdminEmail(actor.email)) {
      return NextResponse.json({ error: "Administrator access required." }, { status: 403 });
    }

    const params = await context.params;
    const parsedId = userIdSchema.safeParse(params.userId);
    if (!parsedId.success) {
      return NextResponse.json({ error: "A valid account ID is required." }, { status: 400 });
    }

    const userId = parsedId.data;
    const admin = createSupabaseAdminClient();
    const [
      authResult,
      profileResult,
      creditsResult,
      usageResult,
      workflowResult,
      auditResult,
    ] = await Promise.all([
      admin.auth.admin.getUserById(userId),
      admin.from("profiles").select("suspended_at").eq("id", userId).maybeSingle(),
      admin.from("ai_credit_accounts").select("credits_remaining,monthly_limit").eq("user_id", userId).maybeSingle(),
      admin.from("ai_usage")
        .select("id,provider,model,request_type,credits_used,created_at")
        .eq("user_id", userId).order("created_at", { ascending: false }).limit(50),
      admin.from("workflow_activity")
        .select("id,repository_full_name,workflow_path,action,created_at")
        .eq("user_id", userId).order("created_at", { ascending: false }).limit(50),
      admin.from("audit_logs")
        .select("id,event,metadata,created_at")
        .eq("user_id", userId).order("created_at", { ascending: false }).limit(50),
    ]);

    if (authResult.error) {
      return NextResponse.json({ error: "Unable to verify the requested account." }, { status: 500 });
    }
    if (!authResult.data.user) {
      return NextResponse.json({ error: "Account not found." }, { status: 404 });
    }
    if (
      profileResult.error ||
      creditsResult.error ||
      usageResult.error ||
      workflowResult.error ||
      auditResult.error
    ) {
      return NextResponse.json({ error: "Unable to load account history." }, { status: 500 });
    }

    const authUser = authResult.data.user;
    return NextResponse.json(
      {
        user: {
          id: authUser.id,
          email: authUser.email ?? "",
          created_at: authUser.created_at,
          last_sign_in_at: authUser.last_sign_in_at ?? null,
          suspended_at: profileResult.data?.suspended_at ?? null,
        },
        credits: creditsResult.data,
        aiUsage: usageResult.data,
        workflowActivity: workflowResult.data,
        auditLogs: auditResult.data,
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch {
    return NextResponse.json({ error: "Unable to load account history." }, { status: 500 });
  }
}
