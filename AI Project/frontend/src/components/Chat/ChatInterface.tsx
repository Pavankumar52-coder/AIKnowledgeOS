import { useState, useRef, useEffect } from "react";
import {
  Send,
  Square,
  Loader2,
  User,
  Trash2,
  Copy,
  Check,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  X,
  Search,
  PanelLeftOpen,
  PanelLeftClose,
  PanelRightOpen,
  MessageSquare,
} from "lucide-react";
import {
  queryKnowledgeBaseStream,
  clearChatSession,
  listChatSessions,
  fetchSessionMessages,
} from "../../services/api";
import type { SourceCitation, ChatSessionSummary, QueryFilters } from "../../services/api";
import MarkdownRenderer from "../ui/MarkdownRenderer";
import SourceCitations from "./SourceCitations";
import SourcesPanel from "./SourcesPanel";
import DocumentPreviewer from "../Documents/DocumentPreviewer";
import { ConfirmDialog } from "../ui/Primitives";
import { useToast } from "../ui/NotificationContext";
import { toSlug } from "../../types/navigation";

interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  sources?: SourceCitation[];
  suggestions?: string[];
}

interface ChatInterfaceProps {
  initialPrompt?: string;
  onInitialPromptConsumed?: () => void;
  initialSessionId?: string | null;
  onSessionSlugChange?: (slug?: string) => void;
}

export default function ChatInterface({
  initialPrompt,
  onInitialPromptConsumed,
  initialSessionId = null,
  onSessionSlugChange,
}: ChatInterfaceProps) {
  const { notify } = useToast();
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [sessionId, setSessionId] = useState<string | null>(initialSessionId);
  const [sessions, setSessions] = useState<ChatSessionSummary[]>([]);
  const [sessionSearch, setSessionSearch] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [leftOpen, setLeftOpen] = useState(true);
  const [rightOpen, setRightOpen] = useState(true);
  const [activeSources, setActiveSources] = useState<SourceCitation[]>([]);

  const [showFilters, setShowFilters] = useState(false);
  const [filterCats, setFilterCats] = useState<string[]>([]);
  const [filterExts, setFilterExts] = useState<string[]>([]);
  const [filterFilename, setFilterFilename] = useState("");
  const [filterMode, setFilterMode] = useState<"AND" | "OR">("AND");

  const [previewFilename, setPreviewFilename] = useState("");
  const [previewHighlight, setPreviewHighlight] = useState("");
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  const activeFilters: QueryFilters | undefined =
    filterCats.length || filterExts.length || filterFilename.trim()
      ? {
          categories: filterCats.length ? filterCats : undefined,
          file_types: filterExts.length ? filterExts : undefined,
          filename_contains: filterFilename.trim() || undefined,
          match_mode: filterMode,
        }
      : undefined;

  const activeFilterCount = filterCats.length + filterExts.length + (filterFilename.trim() ? 1 : 0);

  const refreshSessions = async () => {
    const list = await listChatSessions();
    setSessions(list);
  };

  useEffect(() => {
    refreshSessions();
  }, []);

  useEffect(() => {
    if (initialSessionId) {
      loadSession(initialSessionId);
    }
  }, [initialSessionId]);

  useEffect(() => {
    scrollRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isLoading]);

  const activeSession = sessions.find((s) => s.session_id === sessionId);
  const firstUserMsg = messages.find((m) => m.role === "user")?.content || "";
  const sessionSlug = toSlug(activeSession?.title || firstUserMsg);

  useEffect(() => {
    onSessionSlugChange?.(sessionSlug || undefined);
  }, [sessionSlug]);

  const loadSession = async (targetId: string) => {
    if (!targetId) {
      setSessionId(null);
      setMessages([]);
      setActiveSources([]);
      return;
    }
    const loaded = await fetchSessionMessages(targetId);
    setSessionId(targetId);
    const mapped: Message[] = loaded.map((m) => ({
      id: m.id,
      role: m.role,
      content: m.content,
      sources: m.sources,
    }));
    setMessages(mapped);
    const lastWithSources = [...mapped].reverse().find((m) => m.sources && m.sources.length > 0);
    setActiveSources(lastWithSources?.sources || []);
  };

  const sendPrompt = async (queryText: string) => {
    if (!queryText.trim() || isLoading) return;

    const userMsg: Message = {
      id: Math.random().toString(36).slice(2, 9),
      role: "user",
      content: queryText.trim(),
    };
    const assistantId = Math.random().toString(36).slice(2, 9);

    setMessages((prev) => [
      ...prev,
      userMsg,
      { id: assistantId, role: "assistant", content: "", sources: [], suggestions: [] },
    ]);
    setInput("");
    setIsLoading(true);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      await queryKnowledgeBaseStream(
        userMsg.content,
        sessionId,
        {
          onMeta: (meta) => {
            if (meta.session_id && meta.session_id !== sessionId) {
              setSessionId(meta.session_id);
            }
            setActiveSources(meta.sources || []);
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantId
                  ? { ...m, sources: meta.sources, suggestions: meta.suggestions }
                  : m
              )
            );
          },
          onToken: (token) => {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantId ? { ...m, content: m.content + token } : m
              )
            );
          },
          onReplace: (data) => {
            setActiveSources(data.sources || []);
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantId
                  ? { ...m, content: data.answer, sources: data.sources, suggestions: data.suggestions }
                  : m
              )
            );
          },
        },
        5,
        activeFilters,
        controller.signal
      );
      refreshSessions();
    } catch (err: any) {
      if (err?.name === "AbortError") {
        notify("info", "Generation stopped.");
      } else {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId
              ? { ...m, content: err.message || "Failed to generate response." }
              : m
          )
        );
        notify("error", err.message || "Failed to reach AI Assistant");
      }
    } finally {
      abortRef.current = null;
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (initialPrompt && initialPrompt.trim()) {
      const q = initialPrompt.trim();
      onInitialPromptConsumed?.();
      sendPrompt(q);
    }
  }, [initialPrompt]);

  const handleStop = () => {
    abortRef.current?.abort();
  };

  const handleRegenerate = () => {
    const lastUser = [...messages].reverse().find((m) => m.role === "user");
    if (lastUser) {
      sendPrompt(lastUser.content);
    }
  };

  const handleConfirmClear = async () => {
    setConfirmClearOpen(false);
    if (!sessionId) {
      setMessages([]);
      setActiveSources([]);
      return;
    }
    try {
      await clearChatSession(sessionId);
      setMessages([]);
      setSessionId(null);
      setActiveSources([]);
      refreshSessions();
      notify("success", "Conversation deleted.");
    } catch {
      notify("error", "Failed to delete conversation.");
    }
  };

  const copyToClipboard = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1800);
  };

  const filteredSessions = sessions.filter((s) =>
    s.title.toLowerCase().includes(sessionSearch.toLowerCase())
  );

  const starterPrompts = [
    "What is our company's annual leave policy?",
    "Summarize travel reimbursement limits and receipts",
    "What is the Git pull request and release workflow?",
    "Who do I contact for a lost physical security badge?",
  ];

  return (
    <div className="flex-1 flex h-[calc(100vh-4rem)] overflow-hidden bg-brand-dark">
      {/* Left Region: Conversation History Sidebar */}
      {leftOpen && (
        <aside className="hidden md:flex w-64 border-r border-brand-border bg-brand-card flex-col shrink-0">
          <div className="p-3 border-b border-brand-border space-y-2.5">
            <button
              onClick={() => loadSession("")}
              className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium transition cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              New conversation
            </button>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={sessionSearch}
                onChange={(e) => setSessionSearch(e.target.value)}
                placeholder="Search chats..."
                className="w-full bg-brand-dark border border-brand-border rounded-lg pl-8 pr-2.5 py-1.5 text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:border-indigo-500"
              />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-2 space-y-1">
            {filteredSessions.length === 0 ? (
              <p className="text-xs text-slate-400 text-center py-8">No conversations yet</p>
            ) : (
              filteredSessions.map((s) => {
                const active = s.session_id === sessionId;
                return (
                  <button
                    key={s.session_id}
                    onClick={() => loadSession(s.session_id)}
                    className={`w-full text-left px-3 py-2 rounded-lg text-xs transition flex items-center gap-2 cursor-pointer ${
                      active
                        ? "bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300 font-medium"
                        : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                    }`}
                  >
                    <MessageSquare className="w-3.5 h-3.5 shrink-0 opacity-70" />
                    <span className="truncate">{s.title}</span>
                  </button>
                );
              })
            )}
          </div>
        </aside>
      )}

      {/* Center Region: Conversation & Composer */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Sub-header */}
        <div className="h-14 px-4 border-b border-brand-border bg-brand-card flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <button
              onClick={() => setLeftOpen((v) => !v)}
              className="hidden md:flex p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
              title="Toggle conversation history"
            >
              {leftOpen ? <PanelLeftClose className="w-4 h-4" /> : <PanelLeftOpen className="w-4 h-4" />}
            </button>
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                {activeSession?.title || "New AI Conversation"}
              </h2>
              {sessionSlug && (
                <p className="text-[11px] text-slate-500 font-mono truncate">/app/chat/{sessionSlug}</p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            {messages.length > 0 && (
              <button
                onClick={() => setConfirmClearOpen(true)}
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 transition cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Delete</span>
              </button>
            )}
            {!rightOpen && (
              <button
                onClick={() => setRightOpen(true)}
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-brand-border text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
              >
                <PanelRightOpen className="w-3.5 h-3.5" />
                <span>Sources ({activeSources.length})</span>
              </button>
            )}
          </div>
        </div>

        {/* Message Thread */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-8 py-6">
          {messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center max-w-2xl mx-auto text-center space-y-6">
              <div className="w-12 h-12 rounded-xl bg-brand-card border border-brand-border flex items-center justify-center p-2">
                <img src="/knowledge_os_icon.svg" alt="AI Knowledge OS" className="w-full h-full object-contain" />
              </div>
              <div>
                <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                  Ask your enterprise knowledge base
                </h3>
                <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                  Answers are grounded in your permitted company documents with verifiable citations.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 w-full">
                {starterPrompts.map((p) => (
                  <button
                    key={p}
                    onClick={() => sendPrompt(p)}
                    className="text-left p-3.5 rounded-xl surface-card hover:border-indigo-300 dark:hover:border-indigo-700 text-xs font-medium text-slate-700 dark:text-slate-300 transition cursor-pointer"
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="max-w-3xl mx-auto space-y-5">
              {messages.map((msg, idx) => {
                const isLastAssistant = msg.role === "assistant" && idx === messages.length - 1;
                return (
                  <div
                    key={msg.id}
                    className={`rounded-xl p-5 border animate-fade-in ${
                      msg.role === "user"
                        ? "bg-brand-card border-brand-border ml-6 sm:ml-12"
                        : "bg-slate-50/70 dark:bg-slate-900/50 border-brand-border mr-2 sm:mr-8"
                    }`}
                  >
                    <div className="flex items-start gap-3.5">
                      <div
                        className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 border ${
                          msg.role === "user"
                            ? "bg-slate-100 dark:bg-slate-800 border-brand-border text-slate-600 dark:text-slate-300"
                            : "bg-brand-card border-brand-border p-1.5"
                        }`}
                      >
                        {msg.role === "user" ? (
                          <User className="w-4 h-4" />
                        ) : (
                          <img src="/knowledge_os_icon.svg" alt="Assistant" className="w-full h-full object-contain" />
                        )}
                      </div>

                      <div className="flex-1 min-w-0 space-y-3">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                            {msg.role === "user" ? "You" : "AI Knowledge Assistant"}
                          </span>
                          {msg.role === "assistant" && msg.content && (
                            <div className="flex items-center gap-1">
                              <button
                                onClick={() => copyToClipboard(msg.content, msg.id)}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-800 transition cursor-pointer"
                                title="Copy response"
                              >
                                {copiedId === msg.id ? (
                                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                                ) : (
                                  <Copy className="w-3.5 h-3.5" />
                                )}
                              </button>
                              {isLastAssistant && !isLoading && (
                                <button
                                  onClick={handleRegenerate}
                                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-800 transition cursor-pointer"
                                  title="Regenerate response"
                                >
                                  <RotateCcw className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          )}
                        </div>

                        {msg.role === "assistant" ? (
                          msg.content ? (
                            <MarkdownRenderer content={msg.content} />
                          ) : (
                            <div className="flex items-center gap-2 text-xs text-slate-500 py-1">
                              <Loader2 className="w-3.5 h-3.5 animate-spin text-indigo-600" />
                              <span>Searching permitted documents...</span>
                            </div>
                          )
                        ) : (
                          <p className="text-sm text-slate-800 dark:text-slate-200 whitespace-pre-wrap">
                            {msg.content}
                          </p>
                        )}

                        {msg.sources && msg.sources.length > 0 && (
                          <SourceCitations
                            sources={msg.sources}
                            onPreviewClick={(filename, content) => {
                              setActiveSources(msg.sources || []);
                              setPreviewFilename(filename);
                              setPreviewHighlight(content);
                              setIsPreviewOpen(true);
                            }}
                          />
                        )}

                        {isLastAssistant && !isLoading && msg.suggestions && msg.suggestions.length > 0 && (
                          <div className="flex flex-wrap gap-2 pt-2">
                            {msg.suggestions.map((sug, sIdx) => (
                              <button
                                key={sIdx}
                                onClick={() => sendPrompt(sug)}
                                className="text-xs px-3 py-1.5 rounded-lg border border-brand-border bg-brand-card hover:border-indigo-400 text-slate-600 dark:text-slate-300 transition cursor-pointer"
                              >
                                {sug}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
              <div ref={scrollRef} />
            </div>
          )}
        </div>

        {/* Composer */}
        <footer className="p-4 border-t border-brand-border bg-brand-card shrink-0 space-y-2.5">
          {showFilters && (
            <div className="max-w-3xl mx-auto p-3 rounded-xl bg-brand-dark border border-brand-border space-y-2 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-medium text-slate-500 mr-1">Topic:</span>
                  {["hr", "finance", "engineering", "operations"].map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() =>
                        setFilterCats((p) => (p.includes(cat) ? p.filter((c) => c !== cat) : [...p, cat]))
                      }
                      className={`px-2 py-0.5 rounded-md text-[11px] font-medium border cursor-pointer ${
                        filterCats.includes(cat)
                          ? "bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-700"
                          : "bg-brand-card text-slate-600 dark:text-slate-400 border-brand-border"
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                  <span className="text-[11px] font-medium text-slate-500 ml-2 mr-1">Format:</span>
                  {["pdf", "docx", "md", "csv", "txt"].map((ext) => (
                    <button
                      key={ext}
                      type="button"
                      onClick={() =>
                        setFilterExts((p) => (p.includes(ext) ? p.filter((e) => e !== ext) : [...p, ext]))
                      }
                      className={`px-2 py-0.5 rounded-md text-[11px] font-medium border cursor-pointer ${
                        filterExts.includes(ext)
                          ? "bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-700"
                          : "bg-brand-card text-slate-600 dark:text-slate-400 border-brand-border"
                      }`}
                    >
                      .{ext}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setFilterMode((m) => (m === "AND" ? "OR" : "AND"))}
                    className="px-2 py-0.5 rounded-md border border-brand-border text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 cursor-pointer"
                  >
                    {filterMode}
                  </button>
                  {activeFilterCount > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setFilterCats([]);
                        setFilterExts([]);
                        setFilterFilename("");
                      }}
                      className="text-[11px] text-red-600 font-medium flex items-center gap-0.5 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                      Clear
                    </button>
                  )}
                </div>
              </div>
              <input
                type="text"
                value={filterFilename}
                onChange={(e) => setFilterFilename(e.target.value)}
                placeholder="Condition: filename contains (e.g. leave, policy)..."
                className="w-full bg-brand-card border border-brand-border rounded-lg px-3 py-1.5 text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:border-indigo-500"
              />
            </div>
          )}

          <div className="max-w-3xl mx-auto flex items-end gap-2.5">
            <button
              type="button"
              onClick={() => setShowFilters((v) => !v)}
              title="Scope knowledge filters"
              className={`h-11 px-3 rounded-xl border text-xs font-medium flex items-center gap-1.5 transition cursor-pointer shrink-0 ${
                activeFilterCount > 0 || showFilters
                  ? "bg-indigo-50 border-indigo-200 text-indigo-700 dark:bg-indigo-950/60 dark:border-indigo-700 dark:text-indigo-300"
                  : "bg-brand-card border-brand-border text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
              }`}
            >
              <SlidersHorizontal className="w-4 h-4" />
              {activeFilterCount > 0 && <span>{activeFilterCount}</span>}
            </button>

            <textarea
              rows={1}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  sendPrompt(input);
                }
              }}
              placeholder="Ask a question... (Enter to send, Shift+Enter for newline)"
              disabled={isLoading}
              className="flex-1 resize-none bg-brand-dark border border-brand-border rounded-xl px-4 py-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-indigo-500 min-h-[44px] max-h-32"
            />

            {isLoading ? (
              <button
                type="button"
                onClick={handleStop}
                className="h-11 px-4 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-medium flex items-center gap-1.5 transition cursor-pointer shrink-0"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
                Stop
              </button>
            ) : (
              <button
                type="button"
                disabled={!input.trim()}
                onClick={() => sendPrompt(input)}
                className="h-11 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white text-xs font-medium flex items-center gap-1.5 transition cursor-pointer shrink-0"
              >
                <Send className="w-3.5 h-3.5" />
                Send
              </button>
            )}
          </div>
        </footer>
      </div>

      {/* Right Region: Collapsible Sources Panel */}
      {rightOpen && (
        <div className="hidden xl:block h-full">
          <SourcesPanel
            sources={activeSources}
            onPreviewClick={(filename, content) => {
              setPreviewFilename(filename);
              setPreviewHighlight(content);
              setIsPreviewOpen(true);
            }}
            onClose={() => setRightOpen(false)}
          />
        </div>
      )}

      <DocumentPreviewer
        filename={previewFilename}
        highlightText={previewHighlight}
        isOpen={isPreviewOpen}
        onClose={() => setIsPreviewOpen(false)}
      />

      <ConfirmDialog
        open={confirmClearOpen}
        title="Delete conversation"
        description="This will permanently delete this conversation history from your account."
        confirmLabel="Delete"
        destructive
        onConfirm={handleConfirmClear}
        onCancel={() => setConfirmClearOpen(false)}
      />
    </div>
  );
}
