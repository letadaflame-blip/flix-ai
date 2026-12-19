import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { assertSameOrigin } from "@/lib/http";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export async function POST(request: Request) {
  if (!assertSameOrigin(request)) return NextResponse.json({ error: "Request origin could not be verified." }, { status: 403 });
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    const admin = createSupabaseAdminClient();
    const { error } = await admin.from("github_connections").delete().eq("user_id", user.id);
    if (error) return NextResponse.json({ error: "Unable to disconnect GitHub." }, { status: 500 });
    await admin.from("audit_logs").insert({ user_id: user.id, event: "github.disconnected" });
    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: "Unable to disconnect GitHub." }, { status: 500 });
  }
}
