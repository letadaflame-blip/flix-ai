import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.from("ai_credit_accounts")
      .select("credits_remaining,monthly_limit,updated_at").eq("user_id", user.id).maybeSingle();
    if (error) return NextResponse.json({ error: "Unable to load AI credits." }, { status: 500 });
    return NextResponse.json({ credits: data });
  } catch {
    return NextResponse.json({ error: "Unable to load AI credits." }, { status: 500 });
  }
}
