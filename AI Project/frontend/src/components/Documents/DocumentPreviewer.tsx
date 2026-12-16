import { useState, useEffect } from "react";
import { X, Loader2, BookOpen, ChevronLeft, ChevronRight, AlertCircle } from "lucide-react";
import { fetchDocumentContent } from "../../services/api";
import type { DocumentChunk } from "../../services/api";

interface DocumentPreviewerProps {
  filename: string;
  highlightText?: string;
  isOpen: boolean;
  onClose: () => void;
}

export default function DocumentPreviewer({
  filename,
  highlightText = "",
  isOpen,
  onClose
}: DocumentPreviewerProps) {
  const [chunks, setChunks] = useState<DocumentChunk[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const [activePage, setActivePage] = useState(1);

  useEffect(() => {
    if (isOpen && filename) {
      loadContent();
    }
  }, [isOpen, filename]);

  const loadContent = async () => {
    setIsLoading(true);
    setError("");
    setChunks([]);
    try {
      const data = await fetchDocumentContent(filename);
      setChunks(data);
      
      // If highlightText is provided, find which page it resides on
      if (highlightText) {
        const cleanedHighlight = highlightText.trim().substring(0, 30).toLowerCase();
        const matchingChunk = data.find((c) =>
          c.content.toLowerCase().includes(cleanedHighlight)
        );
        if (matchingChunk) {
          setActivePage(matchingChunk.page);
        } else {
          setActivePage(data[0]?.page || 1);
        }
      } else {
        setActivePage(data[0]?.page || 1);
      }
    } catch (err: any) {
      setError(err.message || "Failed to load document preview content.");
    } finally {
      setIsLoading(false);
    }
  };

  if (!isOpen) return null;

  // Group text content by page index
  const pages = Array.from(new Set(chunks.map((c) => c.page))).sort((a, b) => a - b);
  const pageChunks = chunks.filter((c) => c.page === activePage);

  const handlePrevPage = () => {
    const currentIndex = pages.indexOf(activePage);
    if (currentIndex > 0) {
      setActivePage(pages[currentIndex - 1]);
    }
  };

  const handleNextPage = () => {
    const currentIndex = pages.indexOf(activePage);
    if (currentIndex < pages.length - 1) {
      setActivePage(pages[currentIndex + 1]);
    }
  };

  // Helper to split text and highlight matching chunks
  const renderHighlightedContent = (content: string) => {
    if (!highlightText || !content) return content;
    
    // Simple matching (first 40 characters snippet to avoid regex syntax crashes)
    const snippet = highlightText.trim().substring(0, 45);
    const index = content.toLowerCase().indexOf(snippet.toLowerCase());
    
    if (index === -1) return content;
    
    const before = content.substring(0, index);
    const match = content.substring(index, index + snippet.length);
    const after = content.substring(index + snippet.length);
    
    return (
      <>
        {before}
        <mark className="bg-brand-primary/20 text-slate-800 dark:text-slate-100 rounded px-1 font-semibold border-b border-brand-primary">
          {match}
        </mark>
        {after}
      </>
    );
  };

  return (
    <div className="fixed inset-y-0 right-0 w-full md:w-[480px] bg-brand-card border-l border-brand-border shadow-2xl z-50 flex flex-col h-screen animate-fade-in transition-colors duration-300">
      
      {/* Drawer Header */}
      <div className="h-20 border-b border-brand-border flex items-center justify-between px-6 shrink-0 bg-brand-card">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="p-2 bg-brand-primary/10 rounded-lg text-brand-primary shrink-0">
            <BookOpen className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h3 className="text-xs font-bold text-slate-800 dark:text-slate-100 uppercase truncate" title={filename}>
              {filename}
            </h3>
            <span className="text-[9px] text-slate-500 font-semibold uppercase tracking-wider block mt-0.5">
              Inline Previewer
            </span>
          </div>
        </div>
        <button
          onClick={onClose}
          className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 p-2 hover:bg-brand-dark rounded-xl transition cursor-pointer"
        >
          <X className="w-4.5 h-4.5" />
        </button>
      </div>

      {/* Main Drawer Workspace */}
      <div className="flex-1 overflow-y-auto p-6 space-y-6 bg-brand-dark/20">
        {isLoading && (
          <div className="h-full flex flex-col items-center justify-center text-slate-500 text-xs font-bold uppercase tracking-wider gap-3">
            <Loader2 className="w-5 h-5 animate-spin text-brand-primary" />
            Reading document chunks
          </div>
        )}

        {error && (
          <div className="glass-panel rounded-2xl p-6 text-center text-red-500 text-xs flex flex-col items-center gap-2">
            <AlertCircle className="w-6 h-6 text-red-400" />
            {error}
          </div>
        )}

        {!isLoading && !error && chunks.length === 0 && (
          <div className="text-center text-slate-500 text-xs py-10">
            No text content indexed for this document.
          </div>
        )}

        {!isLoading && !error && chunks.length > 0 && (
          <div className="space-y-6">
            
            {/* Pages Navigation control */}
            <div className="flex items-center justify-between bg-brand-card border border-brand-border rounded-xl p-3.5 shadow-sm">
              <button
                onClick={handlePrevPage}
                disabled={pages.indexOf(activePage) === 0}
                className="p-1.5 hover:bg-brand-dark text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 disabled:opacity-30 rounded-lg transition cursor-pointer"
              >
                <ChevronLeft className="w-4.5 h-4.5" />
              </button>
              <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                Page {activePage} of {pages[pages.length - 1]}
              </span>
              <button
                onClick={handleNextPage}
                disabled={pages.indexOf(activePage) === pages.length - 1}
                className="p-1.5 hover:bg-brand-dark text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 disabled:opacity-30 rounded-lg transition cursor-pointer"
              >
                <ChevronRight className="w-4.5 h-4.5" />
              </button>
            </div>

            {/* Chunks content viewer */}
            <div className="space-y-4">
              {pageChunks.map((c) => (
                <div
                  key={c.id}
                  className="bg-brand-card border border-brand-border rounded-2xl p-5 shadow-sm text-slate-700 dark:text-slate-350 text-xs leading-relaxed whitespace-pre-wrap select-text selection:bg-brand-primary/20"
                >
                  {renderHighlightedContent(c.content)}
                </div>
              ))}
            </div>

          </div>
        )}
      </div>

      {/* Created By footer signature */}
      <div className="p-4 border-t border-brand-border bg-brand-card text-center text-[9px] font-bold text-slate-400 dark:text-slate-600 uppercase tracking-widest shrink-0">
        Created by Pavankumar T
      </div>

    </div>
  );
}
