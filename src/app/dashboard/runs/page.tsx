import { DashboardWorkspace } from "@/components/dashboard-workspace";
import { requirePageUser, isAdminEmail } from "@/lib/auth";

export default async function RunsPage() {
  const user = await requirePageUser();
  return <DashboardWorkspace view="runs" email={user.email ?? ""} isAdmin={isAdminEmail(user.email)} />;
}
