export type AppPage =
  | "home"
  | "chat"
  | "search"
  | "knowledge"
  | "conversations"
  | "activity"
  | "settings";

export type AdminPage =
  | "overview"
  | "users"
  | "roles"
  | "sources"
  | "topics"
  | "ai-config"
  | "evaluation"
  | "audit"
  | "health"
  | "settings";

export type RouteState =
  | { area: "landing" }
  | { area: "login" }
  | { area: "app"; page: AppPage; chatSlug?: string }
  | { area: "admin"; page: AdminPage };

export function routeToPath(route: RouteState): string {
  if (route.area === "landing") return "/";
  if (route.area === "login") return "/login";
  if (route.area === "admin") return `/admin/${route.page}`;
  if (route.page === "chat" && route.chatSlug) return `/app/chat/${route.chatSlug}`;
  return `/app/${route.page}`;
}

export function pathToRoute(pathname: string): RouteState {
  const path = pathname.toLowerCase().replace(/\/+$/, "") || "/";
  if (path === "/") return { area: "landing" };
  if (path === "/login") return { area: "login" };

  if (path.startsWith("/admin")) {
    const seg = (path.split("/")[2] || "overview") as AdminPage;
    const valid: AdminPage[] = [
      "overview",
      "users",
      "roles",
      "sources",
      "topics",
      "ai-config",
      "evaluation",
      "audit",
      "health",
      "settings",
    ];
    return { area: "admin", page: valid.includes(seg) ? seg : "overview" };
  }

  if (path.startsWith("/app")) {
    const parts = path.split("/");
    const seg = (parts[2] || "home") as AppPage;
    const valid: AppPage[] = ["home", "chat", "search", "knowledge", "conversations", "activity", "settings"];
    const page = valid.includes(seg) ? seg : "home";
    const chatSlug = page === "chat" && parts[3] ? parts[3] : undefined;
    return { area: "app", page, chatSlug };
  }

  return { area: "app", page: "home" };
}

export function toSlug(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 48);
}
