import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser, isAdminEmail } from "@/lib/auth";
import { assertSameOrigin } from "@/lib/http";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const settingSchema = z.object({
  key: z.literal("default_ai_credits"),
  value: z.number().int().min(0).max(10_000),
}).strict();

async function authorized() {
  const user = await getCurrentUser();
  return user && isAdminEmail(user.email) ? user : null;
}

export async function GET() {
  try {
    if (!(await authorized())) return NextResponse.json({ error: "Administrator access required." }, { status: 403 });
    const admin = createSupabaseAdminClient();
    const { data, error } = await admin.from("platform_settings").select("key,value,updated_at");
    if (error) return NextResponse.json({ error: "Unable to load system configuration." }, { status: 500 });
    return NextResponse.json({ settings: data });
  } catch {
    return NextResponse.json({ error: "Unable to load system configuration." }, { status: 500 });
  }
}

export async function PUT(request: Request) {
  if (!assertSameOrigin(request)) return NextResponse.json({ error: "Request origin could not be verified." }, { status: 403 });
  let input: z.infer<typeof settingSchema>;
  try { input = settingSchema.parse(await request.json()); }
  catch { return NextResponse.json({ error: "System configuration value is invalid." }, { status: 400 }); }
  try {
    const actor = await authorized();
    if (!actor) return NextResponse.json({ error: "Administrator access required." }, { status: 403 });
    const admin = createSupabaseAdminClient();
    const { error } = await admin.from("platform_settings").upsert({
      key: input.key,
      value: input.value,
      updated_by: actor.id,
      updated_at: new Date().toISOString(),
    });
    if (error) return NextResponse.json({ error: "Unable to save system configuration." }, { status: 500 });
    await admin.from("audit_logs").insert({
      user_id: actor.id,
      event: "admin.system_setting_updated",
      metadata: { key: input.key, value: input.value },
    });
    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: "Unable to save system configuration." }, { status: 500 });
  }
}
