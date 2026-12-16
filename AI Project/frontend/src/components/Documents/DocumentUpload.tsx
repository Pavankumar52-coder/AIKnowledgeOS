import { useState, useEffect, useRef } from "react";
import type { DragEvent, ChangeEvent } from "react";
import { UploadCloud, CheckCircle2, AlertCircle, FileText, Loader2, Trash2, RefreshCw, Layers, Database, Search, SlidersHorizontal, Eye, X } from "lucide-react";
import { uploadDocument, listIndexedDocuments, deleteIndexedDocument, fetchIngestionStatus } from "../../services/api";
import type { DocumentSummary, QueryFilters } from "../../services/api";
import DocumentPreviewer from "./DocumentPreviewer";

interface IngestLog {
  id: string;
  filename: string;
  status: "queued" | "processing" | "completed" | "failed" | "unknown";
  chunksCount?: number;
  error?: string;
  timestamp: string;
}

export default function DocumentUpload() {
  const [documents, setDocuments] = useState<DocumentSummary[]>([]);
  const [isDragActive, setIsDragActive] = useState(false);
  const [isLoadingDocs, setIsLoadingDocs] = useState(false);
  const [logs, setLogs] = useState<IngestLog[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Search & Condition-Based Filters
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCats, setSelectedCats] = useState<string[]>([]);
  const [selectedExts, setSelectedExts] = useState<string[]>([]);
  const [matchMode, setMatchMode] = useState<"AND" | "OR">("AND");
  const [minChunks, setMinChunks] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [showAdvanced, setShowAdvanced] = useState(false);

  // Inline Previewer state
  const [previewFilename, setPreviewFilename] = useState("");
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);

  const userRole = localStorage.getItem("user_profile_role") || "Viewer";
  const isAdmin = userRole === "Admin" || userRole === "System Administrator";

  useEffect(() => {
    fetchDocuments();
  }, [searchQuery, selectedCats, selectedExts, matchMode, minChunks, dateFrom]);

  const fetchDocuments = async () => {
    setIsLoadingDocs(true);
    try {
      const filters: QueryFilters = {
        filename_contains: searchQuery.trim() || undefined,
        categories: selectedCats.length ? selectedCats : undefined,
        file_types: selectedExts.length ? selectedExts : undefined,
        min_chunks: minChunks ? Number(minChunks) : undefined,
        date_from: dateFrom || undefined,
        match_mode: matchMode,
      };
      const docs = await listIndexedDocuments(filters);
      setDocuments(docs);
    } catch (error) {
      console.error("Failed to fetch documents", error);
    } finally {
      setIsLoadingDocs(false);
    }
  };

  const toggleCat = (cat: string) => {
    setSelectedCats((prev) => (prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]));
  };

  const toggleExt = (ext: string) => {
    setSelectedExts((prev) => (prev.includes(ext) ? prev.filter((e) => e !== ext) : [...prev, ext]));
  };

  const clearFilters = () => {
    setSearchQuery("");
    setSelectedCats([]);
    setSelectedExts([]);
    setMatchMode("AND");
    setMinChunks("");
    setDateFrom("");
  };

  const hasActiveFilters = Boolean(searchQuery || selectedCats.length || selectedExts.length || minChunks || dateFrom);

  const handleDrag = (e: DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setIsDragActive(true);
    } else if (e.type === "dragleave") {
      setIsDragActive(false);
    }
  };

  const processFile = async (file: File) => {
    const logId = Math.random().toString(36).substring(2, 9);
    const newLog: IngestLog = {
      id: logId,
      filename: file.name,
      status: "queued",
      timestamp: new Date().toLocaleTimeString(),
    };
    
    setLogs((prev) => [newLog, ...prev]);

    try {
      const response = await uploadDocument(file);
      
      const interval = setInterval(async () => {
        try {
          const statusRes = await fetchIngestionStatus(response.filename);
          if (statusRes.status === "completed") {
            clearInterval(interval);
            setLogs((prev) =>
              prev.map((log) =>
                log.id === logId
                  ? { ...log, status: "completed", chunksCount: statusRes.chunks_count }
                  : log
              )
            );
            fetchDocuments();
          } else if (statusRes.status === "failed") {
            clearInterval(interval);
            setLogs((prev) =>
              prev.map((log) =>
                log.id === logId
                  ? { ...log, status: "failed", error: statusRes.error || "Failed parsing" }
                  : log
              )
            );
          } else {
            setLogs((prev) =>
              prev.map((log) =>
                log.id === logId
                  ? { ...log, status: statusRes.status }
                  : log
              )
            );
          }
        } catch (err: any) {
          clearInterval(interval);
          setLogs((prev) =>
            prev.map((log) =>
              log.id === logId
                ? { ...log, status: "failed", error: err.message || "Failed polling status" }
                : log
            )
          );
        }
      }, 2000);

    } catch (error: any) {
      setLogs((prev) =>
        prev.map((log) =>
          log.id === logId
            ? { ...log, status: "failed", error: error.message || "Upload error occurred" }
            : log
        )
      );
    }
  };

  const handleDelete = async (filename: string) => {
    if (!confirm(`Are you sure you want to delete and unindex "${filename}"?`)) {
      return;
    }
    
    try {
      await deleteIndexedDocument(filename);
      setDocuments((prev) => prev.filter((doc) => doc.filename !== filename));
    } catch (error) {
      alert("Failed to delete document from database.");
    }
  };

  const handleDrop = (e: DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragActive(false);

    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      Array.from(e.dataTransfer.files).forEach(processFile);
    }
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      Array.from(e.target.files).forEach(processFile);
    }
  };

  const triggerFileInput = () => {
    fileInputRef.current?.click();
  };

  // Helper to format file extension tags
  const getFormatDetails = (filename: string) => {
    const ext = filename.split(".").pop()?.toUpperCase() || "TXT";
    let color = "text-blue-400 bg-blue-950/30 border-blue-800/30";
    if (ext === "PDF") color = "text-rose-400 bg-rose-950/30 border-rose-800/30";
    if (ext === "DOCX" || ext === "DOC") color = "text-sky-400 bg-sky-950/30 border-sky-800/30";
    if (ext === "CSV") color = "text-emerald-400 bg-emerald-950/30 border-emerald-800/30";
    if (ext === "MD") color = "text-purple-400 bg-purple-950/30 border-purple-800/30";
    return { label: ext, style: color };
  };

  // Helper to count total chunks across all documents
  const totalChunks = documents.reduce((sum, doc) => sum + doc.chunk_count, 0);

  return (
    <div className="flex-1 p-8 overflow-y-auto max-w-6xl mx-auto w-full space-y-10 animate-fade-in">
      {/* Page Title */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-wide text-slate-100 uppercase">
            Workspace Document Library
          </h1>
          <p className="text-slate-500 text-xs mt-1">
            Upload and view corporate guidelines, manuals, and documents.
          </p>
        </div>
        <button
          onClick={fetchDocuments}
          disabled={isLoadingDocs}
          className="flex items-center gap-2 text-xs font-bold px-4 py-2 border border-brand-border hover:border-brand-secondary bg-brand-card rounded-xl text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 disabled:text-slate-650 transition cursor-pointer select-none"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isLoadingDocs ? "animate-spin" : ""}`} />
          Refresh Library
        </button>
      </div>

      {/* Metrics Row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
        <div className="glass-panel rounded-2xl p-5 flex items-center gap-4">
          <div className="p-3 bg-brand-primary/10 border border-brand-primary/20 rounded-xl text-brand-primary">
            <FileText className="w-5 h-5" />
          </div>
          <div>
            <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Total Files</span>
            <h3 className="text-lg font-extrabold text-slate-850 dark:text-slate-100 mt-0.5">{documents.length}</h3>
          </div>
        </div>

        <div className="glass-panel rounded-2xl p-5 flex items-center gap-4">
          <div className="p-3 bg-brand-secondary/10 border border-brand-secondary/20 rounded-xl text-brand-secondary">
            <Layers className="w-5 h-5" />
          </div>
          <div>
            <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Searchable Sections</span>
            <h3 className="text-lg font-extrabold text-slate-850 dark:text-slate-100 mt-0.5">{totalChunks}</h3>
          </div>
        </div>

        <div className="glass-panel rounded-2xl p-5 flex items-center gap-4">
          <div className="p-3 bg-indigo-500/10 border border-indigo-500/20 rounded-xl text-indigo-400">
            <Database className="w-5 h-5" />
          </div>
          <div>
            <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Library Index</span>
            <h3 className="text-lg font-extrabold text-slate-850 dark:text-slate-100 mt-0.5">Search Index</h3>
          </div>
        </div>
      </div>

      {/* Drag & Drop Area (Admin Only) */}
      {isAdmin && (
        <div
          onDragEnter={handleDrag}
          onDragOver={handleDrag}
          onDragLeave={handleDrag}
          onDrop={handleDrop}
          onClick={triggerFileInput}
          className={`glass-panel border-2 border-dashed rounded-2xl p-8 text-center cursor-pointer transition-all duration-300 ${
            isDragActive
              ? "border-brand-primary bg-brand-primary/5 shadow-md shadow-brand-primary/5 animate-pulse-border"
              : "border-brand-border bg-brand-card hover:bg-brand-dark/40"
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            className="hidden"
            multiple
            accept=".pdf,.docx,.txt,.csv,.md"
            onChange={handleFileChange}
          />
          <div className="flex flex-col items-center gap-3">
            <div className="p-3 bg-brand-dark rounded-full border border-brand-border">
              <UploadCloud className="w-7 h-7 text-brand-primary" />
            </div>
            <div>
              <p className="text-slate-700 dark:text-slate-200 font-semibold text-sm tracking-wide">
                Drag & Drop file to upload, or <span className="text-brand-primary hover:underline">browse</span>
              </p>
              <p className="text-slate-550 dark:text-slate-500 text-[10px] mt-1 uppercase tracking-wider">
                PDF, DOCX, TXT, CSV, MD (Max 25 MB)
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Searchable Document Management & Condition Filters */}
      <div className="glass-panel rounded-2xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search documents by filename..."
              className="w-full bg-brand-dark border border-brand-border rounded-xl pl-10 pr-4 py-2.5 text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:border-brand-primary"
            />
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setMatchMode((m) => (m === "AND" ? "OR" : "AND"))}
              className="px-3 py-2 rounded-xl text-[10px] font-extrabold uppercase border border-brand-border bg-brand-dark text-brand-primary cursor-pointer"
              title="Toggle condition logic"
            >
              Match: {matchMode}
            </button>
            <button
              type="button"
              onClick={() => setShowAdvanced((v) => !v)}
              className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-[10px] font-bold uppercase border transition cursor-pointer ${
                showAdvanced
                  ? "bg-brand-primary/10 border-brand-primary/30 text-brand-primary"
                  : "bg-brand-dark border-brand-border text-slate-400 hover:text-slate-200"
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              Conditions
            </button>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="flex items-center gap-1 px-2.5 py-2 rounded-xl text-[10px] font-bold uppercase border border-red-500/20 bg-red-500/10 text-red-400 cursor-pointer"
              >
                <X className="w-3 h-3" />
                Reset
              </button>
            )}
          </div>
        </div>

        {/* Category & File Type Pills */}
        <div className="flex flex-wrap items-center gap-4 text-[10px]">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-bold text-slate-400 uppercase mr-1">Topic:</span>
            {["hr", "finance", "engineering", "operations"].map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => toggleCat(cat)}
                className={`px-2.5 py-1 rounded-lg font-bold uppercase border transition cursor-pointer ${
                  selectedCats.includes(cat)
                    ? "bg-brand-primary/15 text-brand-primary border-brand-primary/30"
                    : "bg-brand-dark/50 text-slate-400 border-brand-border hover:text-slate-200"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-bold text-slate-400 uppercase mr-1">Format:</span>
            {["pdf", "docx", "md", "csv", "txt"].map((ext) => (
              <button
                key={ext}
                type="button"
                onClick={() => toggleExt(ext)}
                className={`px-2.5 py-1 rounded-lg font-bold uppercase border transition cursor-pointer ${
                  selectedExts.includes(ext)
                    ? "bg-indigo-500/15 text-indigo-400 border-indigo-500/30"
                    : "bg-brand-dark/50 text-slate-400 border-brand-border hover:text-slate-200"
                }`}
              >
                .{ext}
              </button>
            ))}
          </div>
        </div>

        {showAdvanced && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-brand-border">
            <div className="space-y-1">
              <label className="text-[10px] font-bold text-slate-400 uppercase">Minimum Sections</label>
              <input
                type="number"
                min={1}
                placeholder="e.g. 2"
                value={minChunks}
                onChange={(e) => setMinChunks(e.target.value)}
                className="w-full bg-brand-dark border border-brand-border rounded-xl px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-brand-primary"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[10px] font-bold text-slate-400 uppercase">Added After Date</label>
              <input
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                className="w-full bg-brand-dark border border-brand-border rounded-xl px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-brand-primary"
              />
            </div>
          </div>
        )}
      </div>

      {/* Document Grid Section */}
      <div>
        <h2 className="text-[10px] font-bold text-slate-400 dark:text-slate-500 tracking-wider uppercase mb-5">
          {hasActiveFilters ? `Filtered Documents (${documents.length})` : `Available Documents (${documents.length})`}
        </h2>

        {documents.length === 0 ? (
          <div className="glass-panel rounded-2xl p-10 text-center text-slate-550 dark:text-slate-400 text-sm">
            {hasActiveFilters
              ? "No accessible documents match your current filter conditions."
              : "No documents in the library. Upload files to get started."}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {documents.map((doc) => {
              const format = getFormatDetails(doc.filename);
              return (
                <div
                  key={doc.filename}
                  className="glass-panel glass-panel-hover rounded-2xl p-5 flex flex-col justify-between"
                >
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex items-center gap-3 min-w-0">
                      <span className={`text-[10px] font-extrabold px-2.5 py-1 border rounded-lg shrink-0 ${format.style}`}>
                        {format.label}
                      </span>
                      <h4 className="text-xs font-bold text-slate-800 dark:text-slate-200 truncate pr-2">
                        {doc.filename}
                      </h4>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        onClick={() => {
                          setPreviewFilename(doc.filename);
                          setIsPreviewOpen(true);
                        }}
                        title="Preview document chunks"
                        className="text-slate-400 hover:text-brand-primary p-1.5 hover:bg-brand-dark rounded-lg transition cursor-pointer"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                      {isAdmin && (
                        <button
                          onClick={() => handleDelete(doc.filename)}
                          title="Delete document"
                          className="text-slate-400 hover:text-red-500 p-1.5 hover:bg-brand-dark rounded-lg transition cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between border-t border-brand-border pt-4 mt-5 text-[10px] font-semibold text-slate-500 tracking-wider uppercase">
                    <div className="flex items-center gap-3">
                      <div className="flex items-center gap-1.5">
                        <Layers className="w-3.5 h-3.5 text-slate-400" />
                        <span>{doc.chunk_count} Sections</span>
                      </div>
                      {doc.category && (
                        <span className="px-2 py-0.5 rounded-md bg-brand-primary/10 border border-brand-primary/20 text-brand-primary text-[8px] font-extrabold uppercase">
                          {doc.category}
                        </span>
                      )}
                    </div>
                    <span>
                      {doc.added_at ? new Date(doc.added_at * 1000).toLocaleDateString() : ""}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Upload Logs Section */}
      {logs.length > 0 && (
        <div className="pt-4">
          <h2 className="text-[10px] font-bold text-slate-400 tracking-wider uppercase mb-4">
            Processing Logs
          </h2>
          <div className="space-y-2.5">
            {logs.map((log) => (
              <div
                key={log.id}
                className="glass-panel rounded-xl px-5 py-4 flex items-center justify-between text-xs"
              >
                <div className="flex items-center gap-3">
                  <FileText className="w-4 h-4 text-slate-400 animate-pulse" />
                  <div>
                    <span className="font-semibold text-slate-300">{log.filename}</span>
                    <span className="text-slate-500 text-[10px] block mt-0.5">{log.timestamp}</span>
                  </div>
                </div>

                <div>
                  {log.status === "queued" && (
                    <span className="flex items-center gap-2 text-slate-450 font-semibold uppercase tracking-wider text-[10px]">
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      Queued
                    </span>
                  )}
                  {log.status === "processing" && (
                    <span className="flex items-center gap-2 text-indigo-400 font-semibold uppercase tracking-wider text-[10px]">
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      Reading document
                    </span>
                  )}
                  {log.status === "completed" && (
                    <span className="flex items-center gap-2 text-brand-primary font-semibold uppercase tracking-wider text-[10px]">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Completed
                    </span>
                  )}
                  {log.status === "failed" && (
                    <span className="flex items-center gap-2 text-red-400 font-semibold uppercase tracking-wider text-[10px]">
                      <AlertCircle className="w-3.5 h-3.5" />
                      Failed
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <DocumentPreviewer
        isOpen={isPreviewOpen}
        onClose={() => setIsPreviewOpen(false)}
        filename={previewFilename}
      />
    </div>
  );
}
