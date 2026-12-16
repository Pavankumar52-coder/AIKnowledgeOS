import { BookOpen, FileText, ExternalLink, PanelRightClose } from "lucide-react";
import type { SourceCitation } from "../../services/api";
import { StatusBadge } from "../ui/Primitives";

interface SourcesPanelProps {
  sources: SourceCitation[];
  onPreviewClick: (filename: string, content: string) => void;
  onClose: () => void;
}

export default function SourcesPanel({ sources, onPreviewClick, onClose }: SourcesPanelProps) {
  return (
    <aside className="w-80 xl:w-96 border-l border-brand-border bg-brand-card flex flex-col h-full shrink-0">
      <div className="h-14 px-4 border-b border-brand-border flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2">
          <BookOpen className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
          <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
            Sources &amp; Context ({sources.length})
          </span>
        </div>
        <button
          onClick={onClose}
          className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
          title="Collapse sources panel"
        >
          <PanelRightClose className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {sources.length === 0 ? (
          <div className="py-12 text-center space-y-2">
            <BookOpen className="w-6 h-6 text-slate-300 dark:text-slate-600 mx-auto" />
            <p className="text-xs font-medium text-slate-500">No active citations</p>
            <p className="text-[11px] text-slate-400 max-w-[220px] mx-auto">
              Ask a question or select an assistant message to inspect retrieved document passages.
            </p>
          </div>
        ) : (
          <>
            <p className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">
              Cited &amp; Retrieved Passages
            </p>
            {sources.map((src, idx) => {
              const pct = Math.max(0, Math.min(100, Math.round(src.similarity * 100)));
              const variant = pct >= 80 ? "success" : pct >= 60 ? "info" : "neutral";
              return (
                <div
                  key={src.id || idx}
                  className="rounded-xl border border-brand-border bg-brand-dark/50 p-3.5 space-y-2.5 hover:border-indigo-300 dark:hover:border-indigo-700 transition"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <FileText className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
                      <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {src.filename}
                      </span>
                    </div>
                    <StatusBadge variant={variant}>{pct}%</StatusBadge>
                  </div>

                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed line-clamp-4">
                    {src.content}
                  </p>

                  <div className="flex items-center justify-between pt-2 border-t border-brand-border text-[11px] text-slate-500">
                    <span>Page {src.page || 1}</span>
                    <button
                      onClick={() => onPreviewClick(src.filename, src.content)}
                      className="inline-flex items-center gap-1 font-medium text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                    >
                      <ExternalLink className="w-3 h-3" />
                      Preview document
                    </button>
                  </div>
                </div>
              );
            })}
          </>
        )}
      </div>
    </aside>
  );
}
