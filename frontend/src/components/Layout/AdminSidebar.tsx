import {
  LayoutDashboard,
  Users,
  Shield,
  Database,
  Tags,
  Cpu,
  BarChart2,
  FileWarning,
  HeartPulse,
  Settings,
  ArrowLeft,
  Sun,
  Moon,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
} from "lucide-react";
import type { AdminPage } from "../../types/navigation";
import { StatusBadge, UserAvatar } from "../ui/Primitives";

interface AdminSidebarProps {
  activePage: AdminPage;
  onSelectPage: (page: AdminPage) => void;
  onReturnToApp: () => void;
  userName: string;
  theme: "light" | "dark";
  toggleTheme: () => void;
  onLogout: () => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const ADMIN_ITEMS: { id: AdminPage; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "users", label: "Users & Teams", icon: Users },
  { id: "roles", label: "Roles & Permissions", icon: Shield },
  { id: "sources", label: "Knowledge Sources", icon: Database },
  { id: "topics", label: "Topics & Access", icon: Tags },
  { id: "ai-config", label: "AI Configuration", icon: Cpu },
  { id: "evaluation", label: "Evaluation & Benchmarks", icon: BarChart2 },
  { id: "audit", label: "Security Audit", icon: FileWarning },
  { id: "health", label: "System Health", icon: HeartPulse },
  { id: "settings", label: "Settings", icon: Settings },
];

export default function AdminSidebar({
  activePage,
  onSelectPage,
  onReturnToApp,
  userName,
  theme,
  toggleTheme,
  onLogout,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
}: AdminSidebarProps) {
  const content = (
    <aside
      className={`h-full bg-brand-card border-r border-brand-border flex flex-col justify-between transition-all duration-200 select-none ${
        collapsed ? "w-[72px]" : "w-[240px]"
      }`}
    >
      <div className="flex-1 overflow-y-auto">
        <div className="h-16 px-4 border-b border-brand-border flex items-center justify-between gap-2">
          {!collapsed && (
            <div className="flex items-center gap-2.5 min-w-0">
              <img src="/knowledge_os_icon.svg" alt="AI Knowledge OS" className="w-7 h-7 shrink-0" />
              <div className="min-w-0">
                <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">Admin Console</p>
                <div className="mt-0.5">
                  <StatusBadge variant="info">Administrator</StatusBadge>
                </div>
              </div>
            </div>
          )}
          <button
            onClick={onToggleCollapse}
            className="hidden lg:flex p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
          >
            {collapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
          </button>
        </div>

        <div className="p-2.5 border-b border-brand-border">
          <button
            onClick={() => {
              onReturnToApp();
              onCloseMobile();
            }}
            title={collapsed ? "Employee Workspace" : undefined}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 transition cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
            {!collapsed && <span className="truncate">Employee Workspace</span>}
          </button>
        </div>

        <nav className="p-2.5 space-y-0.5">
          {ADMIN_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activePage === item.id;
            return (
              <button
                key={item.id}
                onClick={() => {
                  onSelectPage(item.id);
                  onCloseMobile();
                }}
                title={collapsed ? item.label : undefined}
                className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-[13px] font-medium transition cursor-pointer ${
                  active
                    ? "bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300"
                    : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-slate-100"
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${active ? "text-indigo-600 dark:text-indigo-400" : ""}`} />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </button>
            );
          })}
        </nav>
      </div>

      <div className="p-3 border-t border-brand-border space-y-2.5">
        {!collapsed && (
          <div className="flex items-center gap-2.5 px-2 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-brand-border">
            <UserAvatar name={userName} size="sm" />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">{userName}</p>
              <p className="text-[11px] text-slate-500">Admin Session</p>
            </div>
          </div>
        )}
        <div className={`flex items-center gap-1.5 ${collapsed ? "flex-col" : ""}`}>
          <button
            onClick={toggleTheme}
            className="flex-1 flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg border border-brand-border text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
          >
            {theme === "dark" ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            {!collapsed && <span>{theme === "dark" ? "Light" : "Dark"}</span>}
          </button>
          <button
            onClick={onLogout}
            className="flex-1 flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg border border-brand-border text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 transition cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            {!collapsed && <span>Sign out</span>}
          </button>
        </div>
      </div>
    </aside>
  );

  return (
    <>
      <div className="hidden lg:block h-screen shrink-0">{content}</div>
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-900/40" onClick={onCloseMobile} />
          <div className="relative z-50 h-full">{content}</div>
        </div>
      )}
    </>
  );
}
