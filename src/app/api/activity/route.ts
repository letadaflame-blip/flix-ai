import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.from("audit_logs")
      .select("id,event,created_at").eq("user_id", user.id)
      .order("created_at", { ascending: false }).limit(50);
    if (error) return NextResponse.json({ error: "Unable to load account activity." }, { status: 500 });
    return NextResponse.json({ items: data });
  } catch {
    return NextResponse.json({ error: "Unable to load account activity." }, { status: 500 });
  }
}
