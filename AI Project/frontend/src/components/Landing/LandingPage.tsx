import { FileText, MessageSquare, BookOpen, UserCheck, HelpCircle, ArrowRight } from "lucide-react";

interface LandingPageProps {
  onNavigateToLogin: () => void;
}

export default function LandingPage({ onNavigateToLogin }: LandingPageProps) {
  const tips = [
    "Pro Tip: Upload guidelines to query instantly.",
    "Pro Tip: Author wikis in markdown to populate the library.",
    "Pro Tip: Toggle themes in the sidebar footer anytime.",
    "Pro Tip: Clear session dialogue to refresh conversation context."
  ];

  return (
    <div className="min-h-screen w-screen bg-slate-50 text-slate-800 font-sans flex flex-col justify-between overflow-x-hidden select-none">
      
      {/* Top Navbar */}
      <header className="w-full bg-white border-b border-slate-200 py-3.5 px-8 flex items-center justify-between sticky top-0 z-50">
        <div className="flex items-center gap-3">
          <img src="/knowledge_os_logo.svg" alt="AI Knowledge OS" className="h-9 w-auto" />
        </div>
        <button
          onClick={onNavigateToLogin}
          className="bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs px-5 py-2.5 rounded-xl flex items-center gap-1.5 transition select-none cursor-pointer"
        >
          Sign In
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </header>

      {/* Main Page Layout */}
      <main className="flex-1 max-w-5xl mx-auto w-full px-6 py-12 md:py-16 space-y-16">
        
        {/* Hero Section */}
        <section className="text-center space-y-6 max-w-3xl mx-auto">
          <h1 className="text-4xl md:text-5xl font-extrabold tracking-tight leading-tight text-slate-900">
            A unified corporate library meets conversational AI.
          </h1>
          <p className="text-slate-600 text-sm md:text-base leading-relaxed max-w-2xl mx-auto">
            Upload policies, organize folders, compile markdown wikis, and chat with an intelligent assistant to locate business insights instantly.
          </p>
          <div className="pt-2">
            <button
              onClick={onNavigateToLogin}
              className="bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs uppercase tracking-widest px-8 py-4 rounded-xl shadow-md transition select-none cursor-pointer"
            >
              Get Started
            </button>
          </div>
        </section>

        {/* Scrolling Banner with Pro Tips */}
        <div className="relative w-full overflow-hidden bg-slate-900 border border-slate-800 rounded-2xl py-4 shadow-md">
          <div className="animate-marquee flex whitespace-nowrap gap-12 text-[10px] font-bold text-slate-350 uppercase tracking-wider">
            {tips.map((tip, idx) => (
              <span key={idx} className="flex items-center gap-2">
                <HelpCircle className="w-4 h-4 text-brand-primary shrink-0" />
                {tip}
              </span>
            ))}
            {/* Duplicate items for infinite marquee loop */}
            {tips.map((tip, idx) => (
              <span key={`dup-${idx}`} className="flex items-center gap-2">
                <HelpCircle className="w-4 h-4 text-brand-primary shrink-0" />
                {tip}
              </span>
            ))}
          </div>
        </div>

        {/* Feature Highlights Grid */}
        <section className="space-y-6">
          <div className="text-center">
            <h2 className="text-xl font-bold text-slate-900 uppercase tracking-wider">Platform Capabilities</h2>
            <p className="text-slate-500 text-xs mt-1">Everything you need to organize and search business records.</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm flex flex-col justify-between">
              <div className="space-y-4">
                <div className="w-10 h-10 rounded-xl bg-emerald-500/10 text-emerald-600 flex items-center justify-center">
                  <FileText className="w-5 h-5" />
                </div>
                <h3 className="font-bold text-sm text-slate-900 uppercase tracking-wide">Document Library</h3>
                <p className="text-slate-500 text-xs leading-relaxed">
                  Upload guides, manual sheets, and checklists. View active files inside card directories and delete documents.
                </p>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm flex flex-col justify-between">
              <div className="space-y-4">
                <div className="w-10 h-10 rounded-xl bg-indigo-500/10 text-indigo-600 flex items-center justify-center">
                  <MessageSquare className="w-5 h-5" />
                </div>
                <h3 className="font-bold text-sm text-slate-900 uppercase tracking-wide">AI Assistant Chat</h3>
                <p className="text-slate-500 text-xs leading-relaxed">
                  Submit questions directly to your library assistant. Inspect references, sources, and matching text segments.
                </p>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm flex flex-col justify-between">
              <div className="space-y-4">
                <div className="w-10 h-10 rounded-xl bg-purple-500/10 text-purple-600 flex items-center justify-center">
                  <BookOpen className="w-5 h-5" />
                </div>
                <h3 className="font-bold text-sm text-slate-900 uppercase tracking-wide">Corporate Wiki</h3>
                <p className="text-slate-500 text-xs leading-relaxed">
                  Write guideline pages in Markdown text. Published articles are immediately parsed and indexed by the assistant.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Platform Information Section (About) */}
        <section className="bg-white border border-slate-200 rounded-3xl p-8 shadow-sm grid grid-cols-1 md:grid-cols-2 gap-8 items-center">
          <div className="space-y-4">
            <span className="text-[9px] font-bold text-emerald-600 tracking-widest uppercase block">
              About the Platform
            </span>
            <h2 className="text-2xl font-extrabold text-slate-900 leading-tight">
              An intelligent repository for your operational guidelines.
            </h2>
            <p className="text-slate-550 text-xs leading-relaxed">
              When documents are added, the system automatically segments and organizes paragraphs into searchable sections. The assistant leverages hybrid retrieval context to prepare clean, verified responses complete with source citation markers.
            </p>
          </div>
          <div className="p-6 bg-slate-50 border border-slate-100 rounded-2xl space-y-4">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-emerald-500/10 rounded-lg text-emerald-600">
                <UserCheck className="w-4.5 h-4.5" />
              </div>
              <div>
                <span className="text-[9px] text-slate-500 font-bold uppercase tracking-wider block">
                  Project Sponsor
                </span>
                <span className="text-xs font-bold text-slate-800">
                  Pavankumar T
                </span>
              </div>
            </div>
            <p className="text-slate-500 text-[11px] leading-relaxed">
              Configured specifically for executive operations, offering administrators unified management over indexed files, markdown documents, and secure query logs.
            </p>
          </div>
        </section>

      </main>

      {/* Corporate Footer */}
      <footer className="w-full bg-white border-t border-slate-200 py-6 px-8 flex flex-col sm:flex-row items-center justify-between text-[10px] font-bold text-slate-500 tracking-wider uppercase gap-4">
        <span>Created by Pavankumar T</span>
        <span>Corporate Knowledge Hub © 2026</span>
      </footer>

    </div>
  );
}
