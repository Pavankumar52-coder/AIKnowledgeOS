import { useState } from "react";
import { Search, FileText, Eye, Clock, Command, SlidersHorizontal } from "lucide-react";
import { queryKnowledgeBase, listIndexedDocuments } from "../../services/api";
import type { SourceCitation, DocumentSummary, QueryFilters } from "../../services/api";
import { PageHeader, StatusBadge, EmptyState, LoadingState, ErrorState } from "../ui/Primitives";
import DocumentPreviewer from "../Documents/DocumentPreviewer";

function HighlightedText({ text, query }: { text: string; query: string }) {
  const terms = query
    .trim()
    .split(/\s+/)
    .filter((t) => t.length > 2);
  if (!terms.length) return <>{text}</>;
  const regex = new RegExp(`(${terms.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`, "gi");
  const parts = text.split(regex);
  return (
    <>
      {parts.map((part, i) =>
        regex.test(part) ? (
          <mark key={i} className="bg-indigo-100 dark:bg-indigo-900/60 text-indigo-900 dark:text-indigo-200 px-0.5 rounded">
            {part}
          </mark>
        ) : (
          <span key={i}>{part}</span>
        )
      )}
    </>
  );
}

export default function SearchPage() {
  const [query, setQuery] = useState("");
  const [mode, setMode] = useState<"hybrid" | "catalog">("hybrid");
  const [history, setHistory] = useState<string[]>([]);
  const [cats, setCats] = useState<string[]>([]);
  const [exts, setExts] = useState<string[]>([]);
  const [dateFrom, setDateFrom] = useState("");
  const [matchMode, setMatchMode] = useState<"AND" | "OR">("AND");

  const [chunks, setChunks] = useState<SourceCitation[]>([]);
  const [docs, setDocs] = useState<DocumentSummary[]>([]);
  const [summaryAnswer, setSummaryAnswer] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searched, setSearched] = useState(false);

  const [previewDoc, setPreviewDoc] = useState("");
  const [previewHighlight, setPreviewHighlight] = useState("");
  const [previewOpen, setPreviewOpen] = useState(false);

  const runSearch = async (qText: string) => {
    const trimmed = qText.trim();
    if (!trimmed) return;
    setQuery(trimmed);
    setLoading(true);
    setError(null);
    setSearched(true);
    setHistory((prev) => [trimmed, ...prev.filter((h) => h !== trimmed)].slice(0, 6));

    const filters: QueryFilters = {
      categories: cats.length ? cats : undefined,
      file_types: exts.length ? exts : undefined,
      date_from: dateFrom || undefined,
      match_mode: matchMode,
    };

    try {
      if (mode === "hybrid") {
        const res = await queryKnowledgeBase(trimmed, null, 8, filters);
        setChunks(res.sources || []);
        setSummaryAnswer(res.answer || "");
        setDocs([]);
      } else {
        const docList = await listIndexedDocuments({ ...filters, filename_contains: trimmed });
        setDocs(docList);
        setChunks([]);
        setSummaryAnswer("");
      }
    } catch (err: any) {
      setError(err.message || "Search failed.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex-1 overflow-y-auto p-6 lg:p-8 max-w-6xl mx-auto w-full space-y-6 animate-fade-in">
      <PageHeader
        title="Enterprise Search"
        description="Search across all permitted documents using hybrid semantic + BM25 retrieval or filename metadata filters."
      />

      {/* Search Box + Mode + Filters */}
      <div className="surface-card rounded-xl p-5 space-y-4">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            runSearch(query);
          }}
          className="flex flex-col sm:flex-row gap-2.5"
        >
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search policies, error codes, engineering docs, contacts..."
              className="w-full bg-brand-dark border border-brand-border rounded-xl pl-10 pr-4 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-indigo-500"
            />
          </div>

          <div className="flex items-center gap-2">
            <select
              value={mode}
              onChange={(e) => setMode(e.target.value as "hybrid" | "catalog")}
              className="bg-brand-dark border border-brand-border rounded-xl px-3 py-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none"
            >
              <option value="hybrid">Hybrid + Rerank (Content)</option>
              <option value="catalog">Filename / Metadata Filter</option>
            </select>
            <button
              type="submit"
              disabled={loading || !query.trim()}
              className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white text-xs font-medium transition cursor-pointer"
            >
              Search
            </button>
          </div>
        </form>

        {/* Condition Filter Bar */}
        <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-brand-border text-xs">
          <span className="flex items-center gap-1 text-[11px] font-medium text-slate-500">
            <SlidersHorizontal className="w-3.5 h-3.5" />
            Filters:
          </span>
          {["hr", "finance", "engineering", "operations"].map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCats((p) => (p.includes(cat) ? p.filter((c) => c !== cat) : [...p, cat]))}
              className={`px-2 py-0.5 rounded-md text-[11px] font-medium border cursor-pointer ${
                cats.includes(cat)
                  ? "bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-700"
                  : "bg-brand-dark text-slate-600 dark:text-slate-400 border-brand-border"
              }`}
            >
              {cat}
            </button>
          ))}
          {["pdf", "docx", "md", "csv", "txt"].map((ext) => (
            <button
              key={ext}
              type="button"
              onClick={() => setExts((p) => (p.includes(ext) ? p.filter((e) => e !== ext) : [...p, ext]))}
              className={`px-2 py-0.5 rounded-md text-[11px] font-medium border cursor-pointer ${
                exts.includes(ext)
                  ? "bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-700"
                  : "bg-brand-dark text-slate-600 dark:text-slate-400 border-brand-border"
              }`}
            >
              .{ext}
            </button>
          ))}
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="bg-brand-dark border border-brand-border rounded-md px-2 py-0.5 text-[11px] text-slate-700 dark:text-slate-300"
          />
          <button
            type="button"
            onClick={() => setMatchMode((m) => (m === "AND" ? "OR" : "AND"))}
            className="px-2 py-0.5 rounded-md border border-brand-border text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 cursor-pointer"
          >
            {matchMode}
          </button>
        </div>

        {history.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-[11px] text-slate-500 flex items-center gap-1">
              <Clock className="w-3 h-3" /> Recent:
            </span>
            {history.map((h) => (
              <button
                key={h}
                onClick={() => runSearch(h)}
                className="text-[11px] px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-indigo-600 cursor-pointer"
              >
                {h}
              </button>
            ))}
          </div>
        )}
      </div>

      {error && <ErrorState message={error} onRetry={() => runSearch(query)} />}
      {loading && <LoadingState message="Searching permitted knowledge..." />}

      {!loading && searched && mode === "hybrid" && (
        <div className="space-y-4">
          {summaryAnswer && (
            <div className="surface-card rounded-xl p-5 space-y-2 border-l-4 border-l-indigo-600">
              <div className="flex items-center gap-2 text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                <Command className="w-3.5 h-3.5" />
                Knowledge Answer Summary
              </div>
              <p className="text-sm text-slate-800 dark:text-slate-200 leading-relaxed whitespace-pre-wrap">
                {summaryAnswer}
              </p>
            </div>
          )}

          {chunks.length === 0 ? (
            <EmptyState
              title="No matching passages found"
              description="Try broader keywords or adjust your topic/format filters."
            />
          ) : (
            <div className="space-y-3">
              <p className="text-xs font-medium text-slate-500">{chunks.length} matching passages</p>
              {chunks.map((c, idx) => (
                <div key={c.id || idx} className="surface-card rounded-xl p-4 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <FileText className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                      <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">{c.filename}</span>
                      <StatusBadge variant="neutral">Page {c.page}</StatusBadge>
                      <StatusBadge variant="info">{Math.round(c.similarity * 100)}% match</StatusBadge>
                    </div>
                    <button
                      onClick={() => {
                        setPreviewDoc(c.filename);
                        setPreviewHighlight(c.content);
                        setPreviewOpen(true);
                      }}
                      className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      Preview
                    </button>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    <HighlightedText text={c.content} query={query} />
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {!loading && searched && mode === "catalog" && (
        docs.length === 0 ? (
          <EmptyState title="No matching documents" description="No permitted documents matched your filename or filter criteria." />
        ) : (
          <div className="surface-card rounded-xl divide-y divide-brand-border">
            {docs.map((d) => (
              <div key={d.filename} className="p-4 flex items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <FileText className="w-4 h-4 text-slate-400" />
                  <div>
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100">{d.filename}</p>
                    <p className="text-xs text-slate-500">
                      {d.chunk_count} sections · Topic: {d.category || "operations"}
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => {
                    setPreviewDoc(d.filename);
                    setPreviewHighlight("");
                    setPreviewOpen(true);
                  }}
                  className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                >
                  <Eye className="w-3.5 h-3.5" />
                  Preview
                </button>
              </div>
            ))}
          </div>
        )
      )}

      <DocumentPreviewer
        filename={previewDoc}
        highlightText={previewHighlight}
        isOpen={previewOpen}
        onClose={() => setPreviewOpen(false)}
      />
    </div>
  );
}
