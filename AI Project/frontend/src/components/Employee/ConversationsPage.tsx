import { useState, useEffect } from "react";
import { MessagesSquare, Search, Trash2, ArrowRight, Plus } from "lucide-react";
import { listChatSessions, clearChatSession } from "../../services/api";
import type { ChatSessionSummary } from "../../services/api";
import { PageHeader, EmptyState, LoadingState, ConfirmDialog } from "../ui/Primitives";
import { useToast } from "../ui/NotificationContext";
import { toSlug } from "../../types/navigation";

interface ConversationsPageProps {
  onResumeSession: (sessionId: string) => void;
  onNewChat: () => void;
}

export default function ConversationsPage({ onResumeSession, onNewChat }: ConversationsPageProps) {
  const { notify } = useToast();
  const [sessions, setSessions] = useState<ChatSessionSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState<"newest" | "oldest" | "title">("newest");
  const [deleteTarget, setDeleteTarget] = useState<ChatSessionSummary | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const data = await listChatSessions();
      setSessions(data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await clearChatSession(deleteTarget.session_id);
      setSessions((prev) => prev.filter((s) => s.session_id !== deleteTarget.session_id));
      notify("success", "Conversation deleted.");
    } catch {
      notify("error", "Failed to delete conversation.");
    } finally {
      setDeleteTarget(null);
    }
  };

  const filtered = sessions
    .filter((s) => s.title.toLowerCase().includes(search.toLowerCase()))
    .sort((a, b) => {
      if (sortBy === "title") return a.title.localeCompare(b.title);
      if (sortBy === "oldest") return a.updated_at.localeCompare(b.updated_at);
      return b.updated_at.localeCompare(a.updated_at);
    });

  return (
    <div className="flex-1 overflow-y-auto p-6 lg:p-8 max-w-6xl mx-auto w-full space-y-6 animate-fade-in">
      <PageHeader
        title="My Conversations"
        description="Resume or manage your persisted AI Assistant conversation threads."
        actions={
          <button
            onClick={onNewChat}
            className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium transition cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            New conversation
          </button>
        }
      />

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search conversations..."
            className="w-full bg-brand-card border border-brand-border rounded-xl pl-9 pr-4 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-indigo-500"
          />
        </div>
        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as "newest" | "oldest" | "title")}
          className="bg-brand-card border border-brand-border rounded-xl px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200"
        >
          <option value="newest">Sort: Most recent</option>
          <option value="oldest">Sort: Oldest first</option>
          <option value="title">Sort: Title (A–Z)</option>
        </select>
      </div>

      {loading ? (
        <LoadingState message="Loading conversations..." />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<MessagesSquare className="w-5 h-5" />}
          title="No conversations found"
          description="Start a new chat in Ask AI to save conversations here."
        />
      ) : (
        <div className="surface-card rounded-xl divide-y divide-brand-border">
          {filtered.map((s) => (
            <div
              key={s.session_id}
              className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition"
            >
              <div className="min-w-0">
                <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">{s.title}</p>
                <p className="text-xs text-slate-500 mt-0.5 font-mono">
                  /app/chat/{toSlug(s.title) || "session"} · Updated {new Date(s.updated_at).toLocaleString()}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={() => onResumeSession(s.session_id)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-brand-border bg-brand-card hover:border-indigo-400 text-xs font-medium text-slate-700 dark:text-slate-200 transition cursor-pointer"
                >
                  Resume <ArrowRight className="w-3 h-3" />
                </button>
                <button
                  onClick={() => setDeleteTarget(s)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 transition cursor-pointer"
                  title="Delete conversation"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete conversation"
        description={`Delete "${deleteTarget?.title}"? This action cannot be undone.`}
        confirmLabel="Delete"
        destructive
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
