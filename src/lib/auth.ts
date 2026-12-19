import "server-only";

import { redirect } from "next/navigation";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function getCurrentUser() {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return null;

  const admin = createSupabaseAdminClient();
  const { data: profile, error: profileError } = await admin
    .from("profiles")
    .select("suspended_at")
    .eq("id", data.user.id)
    .maybeSingle();
  if (profileError) throw new Error("Unable to verify account status.");
  if (profile?.suspended_at) return null;
  return data.user;
}

export async function requireUser() {
  const user = await getCurrentUser();
  if (!user) throw new Error("Authentication required.");
  return user;
}

export async function requirePageUser() {
  const user = await getCurrentUser();
  if (!user) redirect("/signin");
  return user;
}

export function isAdminEmail(email?: string | null) {
  if (!email) return false;
  const configured = process.env.ADMIN_EMAILS?.split(",").map((value) => value.trim().toLowerCase()) ?? [];
  return configured.filter(Boolean).includes(email.toLowerCase());
}
