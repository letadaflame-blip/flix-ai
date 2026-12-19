import { NextResponse } from "next/server";
import { getCurrentUser, isAdminEmail } from "@/lib/auth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user || !isAdminEmail(user.email)) {
      return NextResponse.json({ error: "Administrator access required." }, { status: 403 });
    }
    const admin = createSupabaseAdminClient();
    const [users, workflows, aiRequests, recentUsage] = await Promise.all([
      admin.from("profiles").select("id", { count: "exact", head: true }),
      admin.from("workflow_activity").select("id", { count: "exact", head: true }),
      admin.from("ai_usage").select("id", { count: "exact", head: true }),
      admin.from("ai_usage").select("credits_used").order("created_at", { ascending: false }).limit(1000),
    ]);
    if (users.error || workflows.error || aiRequests.error || recentUsage.error) {
      return NextResponse.json({ error: "Unable to load platform statistics." }, { status: 500 });
    }
    return NextResponse.json({
      users: users.count ?? 0,
      workflows: workflows.count ?? 0,
      aiRequests: aiRequests.count ?? 0,
      recentCreditsUsed: (recentUsage.data ?? []).reduce((total, entry) => total + entry.credits_used, 0),
      recentUsageSampled: (aiRequests.count ?? 0) > 1000,
    });
  } catch {
    return NextResponse.json({ error: "Unable to load platform statistics." }, { status: 500 });
  }
}
