import { DashboardWorkspace } from "@/components/dashboard-workspace";
import { requirePageUser, isAdminEmail } from "@/lib/auth";

export default async function FilesPage() {
  const user = await requirePageUser();
  return <DashboardWorkspace view="files" email={user.email ?? ""} isAdmin={isAdminEmail(user.email)} />;
}
