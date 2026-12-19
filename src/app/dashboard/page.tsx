import { DashboardWorkspace } from "@/components/dashboard-workspace";
import { requirePageUser, isAdminEmail } from "@/lib/auth";

export default async function DashboardPage() {
  const user = await requirePageUser();
  return <DashboardWorkspace view="overview" email={user.email ?? ""} isAdmin={isAdminEmail(user.email)} />;
}
