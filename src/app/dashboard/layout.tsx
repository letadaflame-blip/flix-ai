import Link from "next/link";
import { requirePageUser, isAdminEmail } from "@/lib/auth";

const navigation = [
{ href: "/dashboard", title: "Overview", icon: "⌂", view: "overview" },
{ href: "/dashboard/assistant", title: "FLIX AI Chat", icon: "✦", view: "assistant" },
{ href: "/dashboard/generator", title: "Workflow Generator", icon: "◈", view: "generator" },
{ href: "/dashboard/repositories", title: "Repositories", icon: "⌘", view: "repositories" },
{ href: "/dashboard/files", title: "Workflow Files", icon: "▤", view: "files" },
{ href: "/dashboard/runs", title: "Workflow Runs", icon: "◷", view: "runs" },
{ href: "/dashboard/cloud-pc", title: "Cloud PC", icon: "▣", view: "cloud-pc" },
{ href: "/dashboard/activity", title: "Activity History", icon: "↗", view: "activity" },
{ href: "/dashboard/settings", title: "Account Settings", icon: "⚙", view: "settings" },
];

export default async function DashboardLayout({ children }: LayoutProps<"/dashboard">) {
const user = await requirePageUser();
const email = user.email ?? "FLIX AI member";
const isAdmin = isAdminEmail(user.email);
const initials = email.slice(0, 2).toUpperCase();

return (
<div className="dashboard-shell">
<aside className="dashboard-sidebar">
<Link className="brand" href="/">
<span className="brand-mark">F</span>
<span>FLIX<span className="brand-ai">AI</span></span>
</Link>

    <span className="side-label">WORKSPACE</span>

    {navigation.map((item) => (
      <Link className="side-link" href={item.href} key={item.view}>
        <span className="side-icon">{item.icon}</span>
        <span>{item.title}</span>
      </Link>
    ))}

    {isAdmin && (
      <>
        <span className="side-label">ADMINISTRATION</span>
        <Link className="side-link" href="/dashboard/admin">
          <span className="side-icon">◉</span>
          <span>Admin Dashboard</span>
        </Link>
      </>
    )}

    <div className="sidebar-bottom">
      <Link className="side-link" href="/">
        <span className="side-icon">↗</span>
        <span>Back to website</span>
      </Link>

      <div className="user-chip">
        <span className="user-avatar">{initials}</span>
        <span>
          <b>{email.split("@")[0]}</b>
          <small>{email}</small>
        </span>
      </div>
    </div>
  </aside>

  <main className="dashboard-main">
    <div className="dashboard-topbar">
      <span>
        <b>Workspace</b> <span className="muted">/ {email}</span>
      </span>
      <span>FLIX AI <span className="gradient-text">●</span></span>
    </div>

    <div className="dashboard-content">{children}</div>
  </main>
</div>

);
}
