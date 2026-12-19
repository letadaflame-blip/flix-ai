import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    const supabase = await createSupabaseServerClient();
    const conversationId = new URL(request.url).searchParams.get("conversation_id");
    if (conversationId) {
      const { data: conversation, error: conversationError } = await supabase
        .from("ai_conversations")
        .select("id,title,created_at,updated_at")
        .eq("user_id", user.id)
        .eq("id", conversationId)
        .maybeSingle();
      if (conversationError) return NextResponse.json({ error: "Unable to load this conversation." }, { status: 500 });
      if (!conversation) return NextResponse.json({ error: "Conversation not found." }, { status: 404 });
      const { data: messages, error: messageError } = await supabase
        .from("ai_messages")
        .select("id,role,content,created_at")
        .eq("user_id", user.id)
        .eq("conversation_id", conversationId)
        .order("created_at", { ascending: true })
        .limit(200);
      if (messageError) return NextResponse.json({ error: "Unable to load conversation messages." }, { status: 500 });
      return NextResponse.json({ conversation, messages });
    }

    const { data, error } = await supabase
      .from("ai_conversations")
      .select("id,title,created_at,updated_at")
      .eq("user_id", user.id)
      .order("updated_at", { ascending: false })
      .limit(50);
    if (error) return NextResponse.json({ error: "Unable to load conversations." }, { status: 500 });
    return NextResponse.json({ conversations: data });
  } catch {
    return NextResponse.json({ error: "Unable to load chat history." }, { status: 500 });
  }
}
