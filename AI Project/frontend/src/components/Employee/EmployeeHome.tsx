import { useState, useEffect } from "react";
import { Command, Send, FileText, MessageSquare, ArrowRight, Eye } from "lucide-react";
import { listIndexedDocuments, listChatSessions } from "../../services/api";
import type { DocumentSummary, ChatSessionSummary } from "../../services/api";
import { EmptyState, LoadingState, StatusBadge } from "../ui/Primitives";
import DocumentPreviewer from "../Documents/DocumentPreviewer";

interface EmployeeHomeProps {
  userName: string;
  onAskAI: (question: string) => void;
  onOpenChat: (sessionId: string) => void;
  onNavigatePage: (page: "search" | "knowledge" | "conversations") => void;
}

export default function EmployeeHome({
  userName,
  onAskAI,
  onOpenChat,
  onNavigatePage,
}: EmployeeHomeProps) {
  const [query, setQuery] = useState("");
  const [docs, setDocs] = useState<DocumentSummary[]>([]);
  const [sessions, setSessions] = useState<ChatSessionSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [previewDoc, setPreviewDoc] = useState<string>("");
  const [previewOpen, setPreviewOpen] = useState(false);

  useEffect(() => {
    Promise.all([listIndexedDocuments(), listChatSessions()])
      .then(([d, s]) => {
        setDocs(d.slice(0, 6));
        setSessions(s.slice(0, 5));
      })
      .finally(() => setLoading(false));
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;
    onAskAI(query.trim());
  };

  const suggested = [
    "What is our company's leave policy?",
    "How do I submit travel expenses?",
    "What are our Git pull request guidelines?",
    "Who do I contact for IT or security support?",
  ];

  return (
    <div className="flex-1 overflow-y-auto p-6 lg:p-8 max-w-6xl mx-auto w-full space-y-8 animate-fade-in">
      {/* Hero Ask Bar */}
      <div className="surface-card rounded-xl p-6 sm:p-8 space-y-5">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Welcome back, {userName}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Search permitted company documentation or ask the AI assistant in natural language.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Command className="w-4 h-4 text-indigo-600 dark:text-indigo-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder='Ask anything, e.g. "What is our company&#39;s leave policy?"'
              className="w-full bg-brand-dark border border-brand-border rounded-xl pl-10 pr-4 py-3 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-indigo-500"
            />
          </div>
          <button
            type="submit"
            disabled={!query.trim()}
            className="px-5 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white text-sm font-medium flex items-center justify-center gap-2 transition cursor-pointer shrink-0"
          >
            <Send className="w-4 h-4" />
            Ask AI
          </button>
        </form>

        <div className="flex flex-wrap gap-2">
          {suggested.map((q) => (
            <button
              key={q}
              onClick={() => onAskAI(q)}
              className="text-xs px-3 py-1.5 rounded-lg border border-brand-border bg-brand-dark hover:border-indigo-400 text-slate-600 dark:text-slate-300 transition cursor-pointer"
            >
              {q}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <LoadingState message="Loading workspace..." />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Recently Updated Knowledge Sources */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Accessible Knowledge Sources
              </h2>
              <button
                onClick={() => onNavigatePage("knowledge")}
                className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1 cursor-pointer"
              >
                View all <ArrowRight className="w-3 h-3" />
              </button>
            </div>

            {docs.length === 0 ? (
              <EmptyState
                title="No accessible documents"
                description="Documents shared with your role or topic scope will appear here."
              />
            ) : (
              <div className="surface-card rounded-xl divide-y divide-brand-border">
                {docs.map((doc) => (
                  <div
                    key={doc.filename}
                    className="p-3.5 flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <FileText className="w-4 h-4 text-slate-400 shrink-0" />
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                          {doc.filename}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {doc.chunk_count} sections · {doc.added_at ? new Date(doc.added_at * 1000).toLocaleDateString() : ""}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {doc.category && <StatusBadge variant="neutral">{doc.category}</StatusBadge>}
                      <button
                        onClick={() => {
                          setPreviewDoc(doc.filename);
                          setPreviewOpen(true);
                        }}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 transition cursor-pointer"
                        title="Preview document"
                      >
                        <Eye className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Recent Conversations */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Recent Conversations
              </h2>
              <button
                onClick={() => onNavigatePage("conversations")}
                className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1 cursor-pointer"
              >
                View all <ArrowRight className="w-3 h-3" />
              </button>
            </div>

            {sessions.length === 0 ? (
              <EmptyState
                title="No conversations yet"
                description="Start asking questions in Ask AI to build your conversation history."
              />
            ) : (
              <div className="surface-card rounded-xl divide-y divide-brand-border">
                {sessions.map((s) => (
                  <button
                    key={s.session_id}
                    onClick={() => onOpenChat(s.session_id)}
                    className="w-full text-left p-3.5 flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <MessageSquare className="w-4 h-4 text-indigo-500 shrink-0" />
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                          {s.title}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          Updated {new Date(s.updated_at).toLocaleString()}
                        </p>
                      </div>
                    </div>
                    <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      <DocumentPreviewer
        filename={previewDoc}
        isOpen={previewOpen}
        onClose={() => setPreviewOpen(false)}
      />
    </div>
  );
}
