import { useState, useEffect } from "react";
import LandingPage from "./components/Landing/LandingPage";
import LoginGate from "./components/Security/LoginGate";
import AppSidebar from "./components/Layout/AppSidebar";
import AdminSidebar from "./components/Layout/AdminSidebar";
import Topbar from "./components/Layout/Topbar";
import EmployeeHome from "./components/Employee/EmployeeHome";
import ChatInterface from "./components/Chat/ChatInterface";
import SearchPage from "./components/Employee/SearchPage";
import DocumentUpload from "./components/Documents/DocumentUpload";
import ConversationsPage from "./components/Employee/ConversationsPage";
import RecentActivityPage from "./components/Employee/RecentActivityPage";
import ProfileSettings from "./components/Profile/ProfileSettings";
import AdminOverview from "./components/Admin/AdminOverview";
import AdminUsersPage from "./components/Admin/AdminUsersPage";
import AccessControlPanel from "./components/Security/AccessControlPanel";
import { AdminTopicsPage, AdminAIConfigPage } from "./components/Admin/AdminGovernancePages";
import AdminEvaluationPage from "./components/Admin/AdminEvaluationPage";
import { AdminAuditPage, AdminHealthPage } from "./components/Admin/AdminAuditAndHealthPages";
import { ToastProvider } from "./components/ui/NotificationContext";
import { verifySession, logoutUser } from "./services/api";
import { pathToRoute, routeToPath } from "./types/navigation";
import type { RouteState, AppPage, AdminPage } from "./types/navigation";

const APP_TITLES: Record<AppPage, string> = {
  home: "Home",
  chat: "Ask AI",
  search: "Search",
  knowledge: "Knowledge Base",
  conversations: "My Conversations",
  activity: "Recent Activity",
  settings: "Settings",
};

const ADMIN_TITLES: Record<AdminPage, string> = {
  overview: "Overview",
  users: "Users & Teams",
  roles: "Roles & Permissions",
  sources: "Knowledge Sources",
  topics: "Topics & Access",
  "ai-config": "AI Configuration",
  evaluation: "Evaluation & Benchmarks",
  audit: "Security Audit",
  health: "System Health",
  settings: "Settings",
};

function AppShell() {
  const [route, setRoute] = useState<RouteState>(() => pathToRoute(window.location.pathname));
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [userName, setUserName] = useState(localStorage.getItem("user_profile_name") || "User");
  const [userRole, setUserRole] = useState(localStorage.getItem("user_profile_role") || "Viewer");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [pendingPrompt, setPendingPrompt] = useState<string>("");
  const [activeChatSessionId, setActiveChatSessionId] = useState<string | null>(null);

  const isAdmin = userRole === "Admin" || userRole === "System Administrator";
  const displayRole = userRole === "System Administrator" ? "Admin" : userRole;

  const navigate = (next: RouteState, replace = false) => {
    if (next.area === "admin" && !isAdmin) {
      next = { area: "app", page: "home" };
    }
    setRoute(next);
    const targetPath = routeToPath(next);
    if (window.location.pathname !== targetPath) {
      if (replace) {
        window.history.replaceState({}, "", targetPath);
      } else {
        window.history.pushState({}, "", targetPath);
      }
    }
  };

  useEffect(() => {
    const checkSession = async () => {
      try {
        const user = await verifySession();
        localStorage.setItem("user_authenticated", "true");
        localStorage.setItem("user_profile_name", user.username);
        localStorage.setItem("user_profile_role", user.role === "Admin" ? "System Administrator" : user.role);
        localStorage.setItem("user_profile_avatar", user.avatar);
        setUserName(user.username);
        setUserRole(user.role);

        const current = pathToRoute(window.location.pathname);
        if (current.area === "admin" && user.role === "Admin") {
          setRoute(current);
        } else if (current.area === "app") {
          setRoute(current);
        } else {
          navigate({ area: "app", page: "home" }, true);
        }
      } catch {
        localStorage.removeItem("user_authenticated");
        const current = pathToRoute(window.location.pathname);
        if (current.area === "login") {
          setRoute({ area: "login" });
        } else {
          setRoute({ area: "landing" });
          window.history.replaceState({}, "", "/");
        }
      }
    };

    checkSession();

    const onPopState = () => {
      const next = pathToRoute(window.location.pathname);
      if (localStorage.getItem("user_authenticated") !== "true") {
        setRoute(next.area === "login" ? { area: "login" } : { area: "landing" });
        return;
      }
      setRoute(next);
    };
    window.addEventListener("popstate", onPopState);

    const savedTheme = localStorage.getItem("theme") as "light" | "dark" | null;
    setTheme(savedTheme || "light");

    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  useEffect(() => {
    const root = window.document.documentElement;
    if (theme === "dark") root.classList.add("dark");
    else root.classList.remove("dark");
    localStorage.setItem("theme", theme);
  }, [theme]);

  const handleLoginSuccess = () => {
    const name = localStorage.getItem("user_profile_name") || "User";
    const role = localStorage.getItem("user_profile_role") || "Viewer";
    setUserName(name);
    setUserRole(role);
    navigate({ area: "app", page: "home" });
  };

  const handleLogout = async () => {
    try {
      await logoutUser();
    } catch {}
    localStorage.removeItem("user_authenticated");
    navigate({ area: "landing" });
  };

  const handleProfileUpdate = () => {
    setUserName(localStorage.getItem("user_profile_name") || userName);
  };

  if (route.area === "landing") {
    return <LandingPage onNavigateToLogin={() => navigate({ area: "login" })} />;
  }

  if (route.area === "login") {
    return (
      <LoginGate
        onLoginSuccess={handleLoginSuccess}
        onNavigateBack={() => navigate({ area: "landing" })}
      />
    );
  }

  if (route.area === "admin") {
    const activeAdminPage = isAdmin ? route.page : "overview";
    return (
      <div className="flex h-screen w-screen overflow-hidden bg-brand-dark">
        <AdminSidebar
          activePage={activeAdminPage}
          onSelectPage={(page) => navigate({ area: "admin", page })}
          onReturnToApp={() => navigate({ area: "app", page: "home" })}
          userName={userName}
          theme={theme}
          toggleTheme={() => setTheme((t) => (t === "dark" ? "light" : "dark"))}
          onLogout={handleLogout}
          collapsed={sidebarCollapsed}
          onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
          mobileOpen={mobileMenuOpen}
          onCloseMobile={() => setMobileMenuOpen(false)}
        />
        <div className="flex-1 flex flex-col min-w-0">
          <Topbar
            areaLabel="Admin Console"
            pageLabel={ADMIN_TITLES[activeAdminPage]}
            userName={userName}
            userRole={displayRole}
            onOpenMobileMenu={() => setMobileMenuOpen(true)}
            onOpenProfile={() => navigate({ area: "admin", page: "settings" })}
          />
          <main className="flex-1 flex flex-col min-h-0 overflow-hidden">
            {activeAdminPage === "overview" && <AdminOverview />}
            {activeAdminPage === "users" && <AdminUsersPage />}
            {activeAdminPage === "roles" && <AccessControlPanel />}
            {activeAdminPage === "sources" && <DocumentUpload />}
            {activeAdminPage === "topics" && <AdminTopicsPage />}
            {activeAdminPage === "ai-config" && <AdminAIConfigPage />}
            {activeAdminPage === "evaluation" && <AdminEvaluationPage />}
            {activeAdminPage === "audit" && <AdminAuditPage />}
            {activeAdminPage === "health" && <AdminHealthPage />}
            {activeAdminPage === "settings" && <ProfileSettings onProfileUpdate={handleProfileUpdate} />}
          </main>
        </div>
      </div>
    );
  }

  const activeAppPage = route.page;
  return (
    <div className="flex h-screen w-screen overflow-hidden bg-brand-dark">
      <AppSidebar
        activePage={activeAppPage}
        onSelectPage={(page) => {
          if (page === "chat") setActiveChatSessionId(null);
          navigate({ area: "app", page });
        }}
        onSwitchToAdmin={() => navigate({ area: "admin", page: "overview" })}
        isAdmin={isAdmin}
        userName={userName}
        userRole={displayRole}
        theme={theme}
        toggleTheme={() => setTheme((t) => (t === "dark" ? "light" : "dark"))}
        onLogout={handleLogout}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />
      <div className="flex-1 flex flex-col min-w-0">
        <Topbar
          areaLabel="Workspace"
          pageLabel={APP_TITLES[activeAppPage]}
          userName={userName}
          userRole={displayRole}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onQuickSearch={() => navigate({ area: "app", page: "search" })}
          onOpenProfile={() => navigate({ area: "app", page: "settings" })}
        />
        <main className="flex-1 flex flex-col min-h-0 overflow-hidden">
          {activeAppPage === "home" && (
            <EmployeeHome
              userName={userName}
              onAskAI={(q) => {
                setActiveChatSessionId(null);
                setPendingPrompt(q);
                navigate({ area: "app", page: "chat" });
              }}
              onOpenChat={(sid) => {
                setActiveChatSessionId(sid);
                navigate({ area: "app", page: "chat" });
              }}
              onNavigatePage={(p) => navigate({ area: "app", page: p })}
            />
          )}
          {activeAppPage === "chat" && (
            <ChatInterface
              initialPrompt={pendingPrompt}
              onInitialPromptConsumed={() => setPendingPrompt("")}
              initialSessionId={activeChatSessionId}
              onSessionSlugChange={(slug) => {
                if (route.area === "app" && route.page === "chat") {
                  const target = routeToPath({ area: "app", page: "chat", chatSlug: slug });
                  if (window.location.pathname !== target) {
                    window.history.replaceState({}, "", target);
                  }
                }
              }}
            />
          )}
          {activeAppPage === "search" && <SearchPage />}
          {activeAppPage === "knowledge" && <DocumentUpload />}
          {activeAppPage === "conversations" && (
            <ConversationsPage
              onResumeSession={(sid) => {
                setActiveChatSessionId(sid);
                navigate({ area: "app", page: "chat" });
              }}
              onNewChat={() => {
                setActiveChatSessionId(null);
                navigate({ area: "app", page: "chat" });
              }}
            />
          )}
          {activeAppPage === "activity" && (
            <RecentActivityPage
              onOpenChat={(sid) => {
                setActiveChatSessionId(sid);
                navigate({ area: "app", page: "chat" });
              }}
            />
          )}
          {activeAppPage === "settings" && <ProfileSettings onProfileUpdate={handleProfileUpdate} />}
        </main>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ToastProvider>
      <AppShell />
    </ToastProvider>
  );
}
