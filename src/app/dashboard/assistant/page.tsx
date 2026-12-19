import { DashboardWorkspace } from "@/components/dashboard-workspace";
import { requirePageUser, isAdminEmail } from "@/lib/auth";

export default async function AssistantPage() {
  const user = await requirePageUser();
  return <DashboardWorkspace view="assistant" email={user.email ?? ""} isAdmin={isAdminEmail(user.email)} />;
}
