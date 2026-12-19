import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser, isAdminEmail } from "@/lib/auth";
import { assertSameOrigin } from "@/lib/http";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const userUpdateSchema = z.object({
  userId: z.string().uuid(),
  suspended: z.boolean().optional(),
  credits: z.number().int().min(0).max(10_000).optional(),
}).strict();

async function authorizedAdmin() {
  const user = await getCurrentUser();
  return user && isAdminEmail(user.email) ? user : null;
}

export async function GET(request: Request) {
  try {
    if (!(await authorizedAdmin())) return NextResponse.json({ error: "Administrator access required." }, { status: 403 });
    const searchParams = new URL(request.url).searchParams;
    const query = searchParams.get("q")?.trim().toLowerCase() ?? "";
    const admin = createSupabaseAdminClient();
    const page = Math.max(1, Math.min(100, Number(searchParams.get("page")) || 1));
    const usersToShow: { id: string; email?: string; created_at: string; last_sign_in_at?: string }[] = [];
    let hasMore = false;
    if (query) {
      const matches: typeof usersToShow = [];
      for (let scanPage = 1; scanPage <= 20; scanPage += 1) {
        const { data, error } = await admin.auth.admin.listUsers({ page: scanPage, perPage: 100 });
        if (error) return NextResponse.json({ error: "Unable to search accounts." }, { status: 500 });
        matches.push(...data.users.filter((user) => (user.email ?? "").toLowerCase().includes(query)));
        if (data.users.length < 100) break;
        if (scanPage === 20) hasMore = true;
      }
      usersToShow.push(...matches.slice((page - 1) * 100, page * 100));
      hasMore ||= matches.length > page * 100;
    } else {
      const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 100 });
      if (error) return NextResponse.json({ error: "Unable to list accounts." }, { status: 500 });
      usersToShow.push(...data.users);
      hasMore = data.users.length === 100;
    }
    const users = usersToShow
      .map((user) => ({
        id: user.id,
        email: user.email ?? "",
        created_at: user.created_at,
        last_sign_in_at: user.last_sign_in_at ?? null,
      }));
    const { data: profiles } = await admin.from("profiles").select("id,suspended_at")
      .in("id", users.map((user) => user.id));
    const suspended = new Map((profiles ?? []).map((profile) => [profile.id, profile.suspended_at]));
    return NextResponse.json({
      users: users.map((user) => ({ ...user, suspended_at: suspended.get(user.id) ?? null })),
      truncated: hasMore,
    });
  } catch {
    return NextResponse.json({ error: "Unable to list accounts." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  if (!assertSameOrigin(request)) return NextResponse.json({ error: "Request origin could not be verified." }, { status: 403 });
  let input: z.infer<typeof userUpdateSchema>;
  try { input = userUpdateSchema.parse(await request.json()); }
  catch { return NextResponse.json({ error: "Account update is invalid." }, { status: 400 }); }
  try {
    const actor = await authorizedAdmin();
    if (!actor) return NextResponse.json({ error: "Administrator access required." }, { status: 403 });
    const admin = createSupabaseAdminClient();
    if (input.suspended !== undefined) {
      if (input.userId === actor.id && input.suspended) {
        return NextResponse.json({ error: "You cannot suspend your own administrator account." }, { status: 400 });
      }
      const { error } = await admin.from("profiles")
        .update({ suspended_at: input.suspended ? new Date().toISOString() : null })
        .eq("id", input.userId);
      if (error) return NextResponse.json({ error: "Unable to update account status." }, { status: 500 });
      await admin.from("audit_logs").insert({
        user_id: actor.id,
        event: input.suspended ? "admin.user_suspended" : "admin.user_unsuspended",
        metadata: { target_user_id: input.userId },
      });
    }
    if (input.credits !== undefined) {
      const { error } = await admin.from("ai_credit_accounts").upsert({
        user_id: input.userId,
        monthly_limit: input.credits,
        credits_remaining: input.credits,
        updated_at: new Date().toISOString(),
      });
      if (error) return NextResponse.json({ error: "Unable to update account AI credits." }, { status: 500 });
      await admin.from("audit_logs").insert({
        user_id: actor.id,
        event: "admin.ai_credits_updated",
        metadata: { target_user_id: input.userId, credit_limit: input.credits },
      });
    }
    if (input.suspended === undefined && input.credits === undefined) {
      return NextResponse.json({ error: "Provide an account status or credit update." }, { status: 400 });
    }
    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: "Unable to update account status." }, { status: 500 });
  }
}
