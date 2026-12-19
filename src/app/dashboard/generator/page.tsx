import { DashboardWorkspace } from "@/components/dashboard-workspace";
import { requirePageUser, isAdminEmail } from "@/lib/auth";

export default async function GeneratorPage() {
  const user = await requirePageUser();
  return <DashboardWorkspace view="generator" email={user.email ?? ""} isAdmin={isAdminEmail(user.email)} />;
}
