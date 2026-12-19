import { DashboardWorkspace } from "@/components/dashboard-workspace";
import { requirePageUser, isAdminEmail } from "@/lib/auth";

export default async function ActivityPage() {
  const user = await requirePageUser();
  return <DashboardWorkspace view="activity" email={user.email ?? ""} isAdmin={isAdminEmail(user.email)} />;
}
