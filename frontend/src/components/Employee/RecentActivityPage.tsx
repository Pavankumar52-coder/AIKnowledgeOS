import { useState, useEffect } from "react";
import { Activity, FileText, MessageSquare } from "lucide-react";
import { listIndexedDocuments, listChatSessions } from "../../services/api";
import type { DocumentSummary, ChatSessionSummary } from "../../services/api";
import { PageHeader, LoadingState, EmptyState, StatusBadge } from "../ui/Primitives";

export default function RecentActivityPage({
  onOpenChat,
}: {
  onOpenChat: (sessionId: string) => void;
}) {
  const [docs, setDocs] = useState<DocumentSummary[]>([]);
  const [sessions, setSessions] = useState<ChatSessionSummary[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([listIndexedDocuments(), listChatSessions()])
      .then(([d, s]) => {
        setDocs(d.slice(0, 8));
        setSessions(s.slice(0, 8));
      })
      .finally(() => setLoading(false));
  }, []);

  const items = [
    ...sessions.map((s) => ({
      kind: "chat" as const,
      title: s.title,
      ts: new Date(s.updated_at).getTime(),
      id: s.session_id,
      meta: "AI Assistant conversation",
    })),
    ...docs.map((d) => ({
      kind: "doc" as const,
      title: d.filename,
      ts: (d.added_at || 0) * 1000,
      id: d.filename,
      meta: `${d.chunk_count} sections · ${d.category || "operations"}`,
    })),
  ].sort((a, b) => b.ts - a.ts);

  return (
    <div className="flex-1 overflow-y-auto p-6 lg:p-8 max-w-6xl mx-auto w-full space-y-6 animate-fade-in">
      <PageHeader
        title="Recent Activity"
        description="Chronological feed of your recent AI conversations and accessible knowledge updates."
      />

      {loading ? (
        <LoadingState message="Loading activity..." />
      ) : items.length === 0 ? (
        <EmptyState
          icon={<Activity className="w-5 h-5" />}
          title="No recent activity"
          description="Your conversations and newly indexed documents will appear here."
        />
      ) : (
        <div className="surface-card rounded-xl divide-y divide-brand-border">
          {items.map((item) => (
            <div key={`${item.kind}-${item.id}`} className="p-4 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                <div className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 shrink-0">
                  {item.kind === "chat" ? <MessageSquare className="w-4 h-4" /> : <FileText className="w-4 h-4" />}
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">{item.title}</p>
                  <p className="text-xs text-slate-500">{item.meta}</p>
                </div>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <StatusBadge variant={item.kind === "chat" ? "info" : "neutral"}>
                  {item.kind === "chat" ? "Conversation" : "Document"}
                </StatusBadge>
                <span className="text-xs text-slate-500 hidden sm:inline">
                  {item.ts ? new Date(item.ts).toLocaleDateString() : ""}
                </span>
                {item.kind === "chat" && (
                  <button
                    onClick={() => onOpenChat(item.id)}
                    className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                  >
                    Open
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
