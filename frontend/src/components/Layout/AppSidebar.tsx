import {
  Home,
  MessageSquare,
  Search,
  FolderKanban,
  MessagesSquare,
  Activity,
  Settings,
  ShieldCheck,
  Sun,
  Moon,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
} from "lucide-react";
import type { AppPage } from "../../types/navigation";
import { UserAvatar, StatusBadge } from "../ui/Primitives";

interface AppSidebarProps {
  activePage: AppPage;
  onSelectPage: (page: AppPage) => void;
  onSwitchToAdmin: () => void;
  isAdmin: boolean;
  userName: string;
  userRole: string;
  theme: "light" | "dark";
  toggleTheme: () => void;
  onLogout: () => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const NAV_ITEMS: { id: AppPage; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: "home", label: "Home", icon: Home },
  { id: "chat", label: "Ask AI", icon: MessageSquare },
  { id: "search", label: "Search", icon: Search },
  { id: "knowledge", label: "Knowledge Base", icon: FolderKanban },
  { id: "conversations", label: "My Conversations", icon: MessagesSquare },
  { id: "activity", label: "Recent Activity", icon: Activity },
  { id: "settings", label: "Settings", icon: Settings },
];

export default function AppSidebar({
  activePage,
  onSelectPage,
  onSwitchToAdmin,
  isAdmin,
  userName,
  userRole,
  theme,
  toggleTheme,
  onLogout,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
}: AppSidebarProps) {
  const content = (
    <aside
      className={`h-full bg-brand-card border-r border-brand-border flex flex-col justify-between transition-all duration-200 select-none ${
        collapsed ? "w-[72px]" : "w-[240px]"
      }`}
    >
      {/* Top Workspace Header */}
      <div>
        <div className="h-16 px-4 border-b border-brand-border flex items-center justify-between gap-2">
          {!collapsed ? (
            <div className="flex items-center gap-2 min-w-0">
              <img src="/knowledge_os_logo.svg" alt="AI Knowledge OS" className="h-7 w-auto" />
            </div>
          ) : (
            <img src="/knowledge_os_icon.svg" alt="AI Knowledge OS" className="w-7 h-7 mx-auto" />
          )}
          <button
            onClick={onToggleCollapse}
            className="hidden lg:flex p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {collapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="p-2.5 space-y-1">
          {NAV_ITEMS.map((item) => {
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

        {isAdmin && (
          <div className="px-2.5 pt-2 mt-2 border-t border-brand-border">
            <button
              onClick={() => {
                onSwitchToAdmin();
                onCloseMobile();
              }}
              title={collapsed ? "Admin Console" : undefined}
              className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-[13px] font-medium text-indigo-700 dark:text-indigo-300 bg-indigo-50/70 dark:bg-indigo-950/30 hover:bg-indigo-100 dark:hover:bg-indigo-950/60 transition cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4 shrink-0" />
              {!collapsed && <span className="truncate">Admin Console</span>}
            </button>
          </div>
        )}
      </div>

      {/* Bottom Profile & Controls */}
      <div className="p-3 border-t border-brand-border space-y-2.5">
        {!collapsed && (
          <div className="flex items-center gap-2.5 px-2 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-brand-border">
            <UserAvatar name={userName} size="sm" />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">{userName}</p>
              <div className="mt-0.5">
                <StatusBadge variant={isAdmin ? "info" : "neutral"}>{userRole}</StatusBadge>
              </div>
            </div>
          </div>
        )}

        <div className={`flex items-center gap-1.5 ${collapsed ? "flex-col" : ""}`}>
          <button
            onClick={toggleTheme}
            title="Toggle theme"
            className="flex-1 flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg border border-brand-border text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
          >
            {theme === "dark" ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            {!collapsed && <span>{theme === "dark" ? "Light" : "Dark"}</span>}
          </button>
          <button
            onClick={onLogout}
            title="Sign out"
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
