import { DashboardWorkspace } from "@/components/dashboard-workspace";
import { requirePageUser, isAdminEmail } from "@/lib/auth";

export default async function RepositoriesPage() {
  const user = await requirePageUser();
  return <DashboardWorkspace view="repositories" email={user.email ?? ""} isAdmin={isAdminEmail(user.email)} />;
}
