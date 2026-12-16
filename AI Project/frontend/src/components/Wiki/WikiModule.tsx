import { useState } from "react";
import type { FormEvent } from "react";
import { Edit3, CheckCircle2, AlertCircle, Loader2, BookOpen } from "lucide-react";
import { createWikiArticle } from "../../services/api";

interface WikiModuleProps {
  onWikiCreated?: () => void;
}

export default function WikiModule({ onWikiCreated }: WikiModuleProps) {
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("Standard Operations");
  const [content, setContent] = useState("");
  const [status, setStatus] = useState<"idle" | "saving" | "success" | "error">("idle");
  const [errorMessage, setErrorMessage] = useState("");
  const [chunksCount, setChunksCount] = useState<number | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !content.trim()) return;

    setStatus("saving");
    setErrorMessage("");
    setChunksCount(null);

    try {
      const response = await createWikiArticle(title.trim(), category, content.trim());
      setChunksCount(response.chunks_count);
      setStatus("success");
      
      // Clear forms
      setTitle("");
      setContent("");
      
      if (onWikiCreated) {
        onWikiCreated();
      }
    } catch (error: any) {
      setStatus("error");
      setErrorMessage(error.message || "Failed to save and index wiki page");
    }
  };

  const categories = [
    "Standard Operations",
    "Employee Benefits",
    "IT Systems & Setup",
    "Company Culture",
    "Legal & Compliance"
  ];

  return (
    <div className="flex-1 p-8 overflow-y-auto max-w-5xl mx-auto w-full space-y-10 animate-fade-in">
      <div>
        <h1 className="text-xl font-bold tracking-wide text-slate-100 uppercase">
          Create Wiki Page
        </h1>
        <p className="text-slate-500 text-xs mt-1">
          Write guides and documents for the company knowledge library.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Editing Workspace form */}
        <div className="lg:col-span-2 space-y-6">
          <form onSubmit={handleSubmit} className="glass-panel rounded-2xl p-6 space-y-5">
            <div className="space-y-1.5">
              <label className="text-[10px] font-bold text-slate-400 tracking-wider uppercase">
                Article Title
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Employee Handbooks, Vacation Policies"
                required
                className="w-full bg-slate-950/80 border border-slate-900 focus:border-brand-primary/40 focus:ring-1 focus:ring-brand-primary/10 rounded-xl px-4 py-3 text-xs text-slate-200 focus:outline-none transition"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[10px] font-bold text-slate-400 tracking-wider uppercase">
                Category Folder
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full bg-slate-950/80 border border-slate-900 focus:border-brand-primary/40 focus:ring-1 focus:ring-brand-primary/10 rounded-xl px-4 py-3 text-xs text-slate-200 focus:outline-none transition cursor-pointer"
              >
                {categories.map((cat) => (
                  <option key={cat} value={cat} className="bg-slate-900">
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between items-center">
                <label className="text-[10px] font-bold text-slate-400 tracking-wider uppercase">
                  Content Workspace (Markdown supported)
                </label>
                <span className="text-[9px] text-slate-600 font-semibold tracking-mono">
                  {content.length} chars
                </span>
              </div>
              <textarea
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder="Draft article details..."
                rows={12}
                required
                className="w-full bg-slate-950/80 border border-slate-900 focus:border-brand-primary/40 focus:ring-1 focus:ring-brand-primary/10 rounded-xl p-4 text-xs text-slate-200 focus:outline-none font-mono transition leading-relaxed"
              />
            </div>

            <button
              type="submit"
              disabled={status === "saving" || !title.trim() || !content.trim()}
              className="w-full bg-brand-primary hover:bg-brand-primary/90 disabled:bg-slate-900 disabled:text-slate-600 text-slate-950 text-xs font-bold uppercase tracking-wider py-3.5 rounded-xl flex items-center justify-center gap-2 transition duration-200 select-none cursor-pointer"
            >
              {status === "saving" ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  saving page content
                </>
              ) : (
                <>
                  <Edit3 className="w-4 h-4" />
                  Save Wiki Article
                </>
              )}
            </button>
          </form>
        </div>

        {/* Info panel */}
        <div className="space-y-6">
          <div className="glass-panel rounded-2xl p-6 space-y-4">
            <h3 className="text-xs font-bold text-slate-200 uppercase tracking-wider flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-brand-primary" />
              Writing Guidelines
            </h3>
            <p className="text-slate-500 text-xs leading-relaxed">
              Wiki pages are saved inside the workspace library.
            </p>
            <p className="text-slate-500 text-xs leading-relaxed">
              Once published, the contents are split into searchable sections, making the guidelines readable by the AI assistant immediately.
            </p>
          </div>

          {/* Status logs card */}
          {status !== "idle" && (
            <div className="glass-panel rounded-2xl p-6 animate-fade-in">
              {status === "saving" && (
                <div className="flex items-center gap-3 text-indigo-400 text-xs font-semibold uppercase tracking-wider">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Saving Article...
                </div>
              )}

              {status === "success" && (
                <div className="space-y-2">
                  <div className="flex items-center gap-2 text-brand-primary text-xs font-bold uppercase tracking-wider">
                    <CheckCircle2 className="w-4 h-4" />
                    Saved successfully
                  </div>
                  <p className="text-slate-400 text-xs leading-relaxed">
                    Article has been divided into <span className="text-brand-primary font-semibold">{chunksCount} searchable sections</span> and added to the library.
                  </p>
                </div>
              )}

              {status === "error" && (
                <div className="space-y-2">
                  <div className="flex items-center gap-2 text-red-400 text-xs font-bold uppercase tracking-wider">
                    <AlertCircle className="w-4 h-4" />
                    Save Failed
                  </div>
                  <p className="text-slate-400 text-xs leading-relaxed">{errorMessage}</p>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
