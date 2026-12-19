import { DashboardWorkspace } from "@/components/dashboard-workspace";
import { requirePageUser, isAdminEmail } from "@/lib/auth";

export default async function AdminPage() {
  const user = await requirePageUser();
  return <DashboardWorkspace view="admin" email={user.email ?? ""} isAdmin={isAdminEmail(user.email)} />;
}
