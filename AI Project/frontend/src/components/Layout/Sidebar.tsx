import { useState, useEffect } from "react";
import { Database, MessageSquare, BookOpen, Settings, Sun, Moon, Terminal, BarChart3, Shield } from "lucide-react";

interface SidebarProps {
  activeTab: "upload" | "chat" | "wiki" | "profile" | "analytics" | "access";
  setActiveTab: (tab: "upload" | "chat" | "wiki" | "profile" | "analytics" | "access") => void;
  theme: "light" | "dark";
  toggleTheme: () => void;
  profileTrigger: number;
  onLogout: () => void;
}

export default function Sidebar({
  activeTab,
  setActiveTab,
  theme,
  toggleTheme,
  profileTrigger,
  onLogout
}: SidebarProps) {
  const [profile, setProfile] = useState({
    name: "Administrator",
    role: "System Manager",
    avatar: "1"
  });

  const loadProfile = () => {
    setProfile({
      name: localStorage.getItem("user_profile_name") || "Administrator",
      role: localStorage.getItem("user_profile_role") || "System Manager",
      avatar: localStorage.getItem("user_profile_avatar") || "1"
    });
  };

  useEffect(() => {
    loadProfile();
  }, [profileTrigger]);

  const avatars = [
    { id: "1", label: "AD" },
    { id: "2", label: "US" },
    { id: "3", label: "EN" },
    { id: "4", label: "SA" },
    { id: "5", label: "TE" },
    { id: "6", label: "OP" }
  ];

  const currentAvatarLabel = avatars.find((av) => av.id === profile.avatar)?.label || "AD";

  const isAdmin =
    profile.role === "Admin" || profile.role === "System Administrator";

  return (
    <aside className="w-64 bg-brand-card border-r border-brand-border flex flex-col h-screen select-none shrink-0 z-10 transition-colors duration-300">
      
      {/* Brand Header */}
      <div className="h-20 flex items-center gap-3 px-6 border-b border-brand-border">
        <div className="p-2.5 bg-brand-primary/10 border border-brand-primary/20 rounded-xl">
          <Terminal className="w-5 h-5 text-brand-primary animate-pulse" />
        </div>
        <div className="flex flex-col">
          <span className="font-bold text-[10px] text-slate-400 dark:text-slate-500 tracking-widest uppercase block">
            Corporate
          </span>
          <span className="font-extrabold text-sm tracking-wider text-slate-800 dark:text-slate-100 uppercase">
            Knowledge Hub
          </span>
        </div>
      </div>

      {/* Main Navigation Links */}
      <nav className="flex-1 px-4 py-8 space-y-1.5">
        <button
          onClick={() => setActiveTab("upload")}
          className={`w-full flex items-center gap-3.5 px-4 py-3.5 rounded-xl text-xs tracking-wider font-bold uppercase transition-all duration-200 select-none cursor-pointer ${
            activeTab === "upload"
              ? "bg-brand-primary/10 text-brand-primary border-l-2 border-brand-primary"
              : "text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-900/40 hover:text-slate-800 dark:hover:text-slate-200"
          }`}
        >
          <Database className="w-4 h-4" />
          Document Library
        </button>

        <button
          onClick={() => setActiveTab("chat")}
          className={`w-full flex items-center gap-3.5 px-4 py-3.5 rounded-xl text-xs tracking-wider font-bold uppercase transition-all duration-200 select-none cursor-pointer ${
            activeTab === "chat"
              ? "bg-brand-primary/10 text-brand-primary border-l-2 border-brand-primary"
              : "text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-900/40 hover:text-slate-800 dark:hover:text-slate-200"
          }`}
        >
          <MessageSquare className="w-4 h-4" />
          AI Assistant
        </button>

        <button
          onClick={() => setActiveTab("wiki")}
          className={`w-full flex items-center gap-3.5 px-4 py-3.5 rounded-xl text-xs tracking-wider font-bold uppercase transition-all duration-200 select-none cursor-pointer ${
            activeTab === "wiki"
              ? "bg-brand-primary/10 text-brand-primary border-l-2 border-brand-primary"
              : "text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-900/40 hover:text-slate-800 dark:hover:text-slate-200"
          }`}
        >
          <BookOpen className="w-4 h-4" />
          Corporate Wiki
        </button>

        {isAdmin && (
          <>
            <button
              onClick={() => setActiveTab("analytics")}
              className={`w-full flex items-center gap-3.5 px-4 py-3.5 rounded-xl text-xs tracking-wider font-bold uppercase transition-all duration-200 select-none cursor-pointer ${
                activeTab === "analytics"
                  ? "bg-brand-primary/10 text-brand-primary border-l-2 border-brand-primary"
                  : "text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-900/40 hover:text-slate-800 dark:hover:text-slate-200"
              }`}
            >
              <BarChart3 className="w-4 h-4" />
              System Stats
            </button>

            <button
              onClick={() => setActiveTab("access")}
              className={`w-full flex items-center gap-3.5 px-4 py-3.5 rounded-xl text-xs tracking-wider font-bold uppercase transition-all duration-200 select-none cursor-pointer ${
                activeTab === "access"
                  ? "bg-brand-primary/10 text-brand-primary border-l-2 border-brand-primary"
                  : "text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-900/40 hover:text-slate-800 dark:hover:text-slate-200"
              }`}
            >
              <Shield className="w-4 h-4" />
              Access Control
            </button>
          </>
        )}

        <button
          onClick={() => setActiveTab("profile")}
          className={`w-full flex items-center gap-3.5 px-4 py-3.5 rounded-xl text-xs tracking-wider font-bold uppercase transition-all duration-200 select-none cursor-pointer ${
            activeTab === "profile"
              ? "bg-brand-primary/10 text-brand-primary border-l-2 border-brand-primary"
              : "text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-900/40 hover:text-slate-800 dark:hover:text-slate-200"
          }`}
        >
          <Settings className="w-4 h-4" />
          User Profile
        </button>
      </nav>

      {/* Bottom User Profile & Theme controls */}
      <div className="p-4 border-t border-brand-border bg-brand-dark/40 space-y-4">
        {/* User profile card block */}
        <div className="flex items-center justify-between gap-2.5 px-2.5 py-2.5 rounded-xl border border-brand-border bg-brand-card shadow-sm">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-brand-dark border border-brand-border text-slate-700 dark:text-slate-300 flex items-center justify-center text-xs font-bold shrink-0">
              {currentAvatarLabel}
            </div>
            <div className="flex flex-col min-w-0">
              <span className="text-xs font-bold text-slate-800 dark:text-slate-200 truncate">{profile.name}</span>
              <span className="text-[9px] text-slate-500 font-semibold truncate uppercase">{profile.role}</span>
            </div>
          </div>
          <button
            onClick={onLogout}
            className="text-[9px] font-bold text-red-500 hover:text-red-400 uppercase shrink-0 px-2 py-1 rounded bg-red-50 dark:bg-red-950/15 border border-red-200 dark:border-red-900/30 hover:bg-red-100 dark:hover:bg-red-950/25 transition"
          >
            Exit
          </button>
        </div>

        {/* Theme and status */}
        <div className="flex items-center justify-between px-2 text-[10px] font-bold text-slate-450 dark:text-slate-500 tracking-wider uppercase">
          <button
            onClick={toggleTheme}
            className="flex items-center gap-1.5 hover:text-slate-800 dark:hover:text-slate-300 transition cursor-pointer select-none"
          >
            {theme === "dark" ? (
              <>
                <Sun className="w-3.5 h-3.5 text-brand-primary" />
                <span>Light Mode</span>
              </>
            ) : (
              <>
                <Moon className="w-3.5 h-3.5 text-brand-primary" />
                <span>Dark Mode</span>
              </>
            )}
          </button>
          <div className="flex items-center gap-1">
            <span className="w-1.5 h-1.5 bg-brand-primary rounded-full animate-ping" />
            <span className="text-brand-primary font-bold">Connected</span>
          </div>
        </div>

        {/* Created By Credit footer */}
        <div className="text-[10px] text-slate-400 dark:text-slate-600 font-bold tracking-wider uppercase text-center pt-3 border-t border-brand-border/60 select-none">
          Created by Pavankumar T
        </div>
      </div>
    </aside>
  );
}
