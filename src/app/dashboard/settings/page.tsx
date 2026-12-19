import { DashboardWorkspace } from "@/components/dashboard-workspace";
import { requirePageUser, isAdminEmail } from "@/lib/auth";

export default async function SettingsPage() {
  const user = await requirePageUser();
  return <DashboardWorkspace view="settings" email={user.email ?? ""} isAdmin={isAdminEmail(user.email)} />;
}
