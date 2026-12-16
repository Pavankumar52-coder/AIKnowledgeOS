import { Menu, Search, ChevronRight } from "lucide-react";
import { StatusBadge, UserAvatar } from "../ui/Primitives";

interface TopbarProps {
  areaLabel: string;
  pageLabel: string;
  userName: string;
  userRole: string;
  onOpenMobileMenu: () => void;
  onQuickSearch?: () => void;
  onOpenProfile?: () => void;
}

export default function Topbar({
  areaLabel,
  pageLabel,
  userName,
  userRole,
  onOpenMobileMenu,
  onQuickSearch,
  onOpenProfile,
}: TopbarProps) {
  return (
    <header className="h-16 bg-brand-card border-b border-brand-border px-4 lg:px-6 flex items-center justify-between gap-4 shrink-0">
      <div className="flex items-center gap-3 min-w-0">
        <button
          onClick={onOpenMobileMenu}
          className="lg:hidden p-2 rounded-lg border border-brand-border text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          aria-label="Open navigation"
        >
          <Menu className="w-4 h-4" />
        </button>

        <nav className="flex items-center gap-1.5 text-sm min-w-0">
          <span className="text-slate-500 dark:text-slate-400 font-medium truncate">{areaLabel}</span>
          <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          <span className="font-semibold text-slate-900 dark:text-slate-100 truncate">{pageLabel}</span>
        </nav>
      </div>

      <div className="flex items-center gap-3">
        {onQuickSearch && (
          <button
            onClick={onQuickSearch}
            className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-lg border border-brand-border bg-brand-dark text-xs text-slate-500 hover:border-slate-300 dark:hover:border-slate-600 transition cursor-pointer"
          >
            <Search className="w-3.5 h-3.5" />
            <span>Search knowledge...</span>
          </button>
        )}

        <button
          onClick={onOpenProfile}
          className="flex items-center gap-2.5 px-2 py-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
        >
          <UserAvatar name={userName} size="sm" />
          <div className="hidden md:flex items-center gap-2">
            <span className="text-xs font-medium text-slate-800 dark:text-slate-200">{userName}</span>
            <StatusBadge variant={userRole === "Admin" ? "info" : "neutral"}>{userRole}</StatusBadge>
          </div>
        </button>
      </div>
    </header>
  );
}
