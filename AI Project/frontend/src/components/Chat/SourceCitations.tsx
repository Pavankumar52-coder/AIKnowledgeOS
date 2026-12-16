import { useState } from "react";
import { BookOpen, ChevronDown, ChevronUp, FileText, ExternalLink } from "lucide-react";
import type { SourceCitation } from "../../services/api";

interface SourceCitationsProps {
  sources: SourceCitation[];
  onPreviewClick?: (filename: string, content: string) => void;
}

export default function SourceCitations({ sources, onPreviewClick }: SourceCitationsProps) {
  const [expandedIndex, setExpandedIndex] = useState<number | null>(null);

  if (!sources || sources.length === 0) return null;

  const toggleExpand = (index: number) => {
    setExpandedIndex(expandedIndex === index ? null : index);
  };

  return (
    <div className="mt-5 pt-4 border-t border-brand-border/60">
      <div className="flex items-center gap-2 text-[10px] font-bold text-slate-500 tracking-wider uppercase mb-3">
        <BookOpen className="w-3.5 h-3.5 text-brand-primary" />
        Reference Documents ({sources.length})
      </div>
      <div className="space-y-2">
        {sources.map((source, index) => {
          const isExpanded = expandedIndex === index;
          const matchPercent = Math.max(0, Math.min(100, Math.round(source.similarity * 100)));
          
          let matchBadgeColor = "text-amber-500 bg-amber-500/10 border-amber-500/20";
          if (matchPercent >= 85) matchBadgeColor = "text-emerald-500 bg-emerald-500/10 border-emerald-500/20";
          if (matchPercent < 70) matchBadgeColor = "text-slate-400 bg-slate-100 dark:bg-slate-900 border-slate-200 dark:border-slate-800";

          return (
            <div
              key={source.id || index}
              className="bg-brand-card border border-brand-border rounded-xl overflow-hidden transition-all duration-200"
            >
              {/* Citation Header */}
              <div className="w-full flex items-center justify-between p-3.5 hover:bg-brand-dark/40 transition-all duration-150">
                <button
                  onClick={() => toggleExpand(index)}
                  className="flex items-center gap-3 text-[11px] min-w-0 flex-1 text-left cursor-pointer"
                >
                  <div className="flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-300 min-w-0">
                    <FileText className="w-3.5 h-3.5 text-slate-450 shrink-0" />
                    <span className="truncate pr-1">{source.filename}</span>
                  </div>
                  <span className="text-slate-500 font-medium shrink-0">Page {source.page}</span>
                  <span className={`font-semibold px-2 py-0.5 border rounded shrink-0 ${matchBadgeColor}`}>
                    {matchPercent}% relevance match
                  </span>
                </button>

                <div className="flex items-center gap-2 shrink-0 ml-4">
                  {onPreviewClick && (
                    <button
                      onClick={() => onPreviewClick(source.filename, source.content)}
                      className="text-[9px] font-bold text-brand-primary hover:opacity-90 uppercase px-2.5 py-1 rounded bg-brand-primary/10 border border-brand-primary/20 transition cursor-pointer flex items-center gap-1"
                      title="Open inline document preview"
                    >
                      <ExternalLink className="w-2.5 h-2.5" />
                      Preview
                    </button>
                  )}
                  <button
                    onClick={() => toggleExpand(index)}
                    className="p-1 text-slate-400 hover:text-slate-650 dark:hover:text-slate-350 transition cursor-pointer"
                  >
                    {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {/* Citation Details */}
              {isExpanded && (
                <div className="p-4 bg-brand-dark/30 text-slate-600 dark:text-slate-400 text-xs border-t border-brand-border leading-relaxed font-mono whitespace-pre-wrap select-text relative">
                  <div className="absolute top-0 left-0 w-1 h-full bg-brand-primary/20" />
                  {source.content}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
