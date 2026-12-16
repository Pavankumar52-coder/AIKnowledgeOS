import { useState, useEffect } from "react";
import { Tags, Cpu, Info } from "lucide-react";
import { fetchAccessPolicies, updateUserAccess } from "../../services/api";
import type { AccessPoliciesResponse } from "../../services/api";
import { PageHeader, StatusBadge, LoadingState, ErrorState } from "../ui/Primitives";
import { useToast } from "../ui/NotificationContext";

const TOPIC_DESCRIPTIONS: Record<string, string> = {
  hr: "Employee leave, benefits, onboarding, and workplace conduct policies.",
  finance: "Travel reimbursements, payroll, invoicing, and executive compensation.",
  engineering: "Git release workflows, architecture standards, and database specs.",
  operations: "Office security, visitor guidelines, and internal support directories.",
};

export function AdminTopicsPage() {
  const [data, setData] = useState<AccessPoliciesResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      setData(await fetchAccessPolicies());
    } catch (err: any) {
      setError(err.message || "Failed to load topics.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  if (loading) return <LoadingState message="Loading topic permissions..." />;
  if (error) return <div className="p-6"><ErrorState message={error} onRetry={load} /></div>;

  return (
    <div className="flex-1 overflow-y-auto p-6 lg:p-8 max-w-6xl mx-auto w-full space-y-6 animate-fade-in">
      <PageHeader
        title="Topics & Access"
        description="Overview of knowledge categories, associated documents, and users permitted per topic."
      />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {(data?.valid_categories || []).map((cat) => {
          const docsInCat = (data?.indexed_documents || []).filter((d) => (d.category || "operations") === cat);
          const usersWithAccess = Object.entries(data?.users || {})
            .filter(([, pol]) => pol.allowed_categories.includes("*") || pol.allowed_categories.includes(cat))
            .map(([uname]) => uname);

          return (
            <div key={cat} className="surface-card rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Tags className="w-4 h-4 text-indigo-600" />
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 uppercase">{cat}</h3>
                </div>
                <StatusBadge variant="info">{docsInCat.length} documents</StatusBadge>
              </div>
              <p className="text-xs text-slate-500">{TOPIC_DESCRIPTIONS[cat] || "Workspace knowledge topic."}</p>

              <div className="space-y-1.5 pt-2 border-t border-brand-border">
                <p className="text-[11px] font-medium text-slate-500">Users with access ({usersWithAccess.length})</p>
                <div className="flex flex-wrap gap-1.5">
                  {usersWithAccess.map((u) => (
                    <StatusBadge key={u} variant="neutral">{u}</StatusBadge>
                  ))}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function AdminAIConfigPage() {
  const { notify } = useToast();
  const [data, setData] = useState<AccessPoliciesResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      setData(await fetchAccessPolicies());
    } catch (err: any) {
      setError(err.message || "Failed to load AI configuration.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const toggleLlm = async (username: string, current: boolean) => {
    try {
      await updateUserAccess(username, { llm_access_enabled: !current });
      await load();
      notify("success", `Updated AI Assistant access for ${username}`);
    } catch (err: any) {
      notify("error", err.message || "Failed to update LLM access.");
    }
  };

  if (loading) return <LoadingState message="Loading AI configuration..." />;
  if (error) return <div className="p-6"><ErrorState message={error} onRetry={load} /></div>;

  return (
    <div className="flex-1 overflow-y-auto p-6 lg:p-8 max-w-6xl mx-auto w-full space-y-6 animate-fade-in">
      <PageHeader
        title="AI Configuration"
        description="Manage per-user AI Assistant access and review local/cloud model integration settings."
      />

      <div className="surface-card rounded-xl p-5 space-y-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
          <Cpu className="w-4 h-4 text-indigo-600" />
          Pipeline Configuration
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs pt-1">
          <div className="p-3 rounded-lg bg-brand-dark border border-brand-border">
            <span className="text-slate-500 block">Embedding Model</span>
            <span className="font-medium text-slate-900 dark:text-slate-100 mt-0.5 block">BAAI/bge-base-en-v1.5</span>
          </div>
          <div className="p-3 rounded-lg bg-brand-dark border border-brand-border">
            <span className="text-slate-500 block">Cross-Encoder Reranker</span>
            <span className="font-medium text-slate-900 dark:text-slate-100 mt-0.5 block">ms-marco-MiniLM-L-6-v2</span>
          </div>
          <div className="p-3 rounded-lg bg-brand-dark border border-brand-border">
            <span className="text-slate-500 block">LLM Provider</span>
            <span className="font-medium text-slate-900 dark:text-slate-100 mt-0.5 block">Configured via backend .env</span>
          </div>
        </div>
        <p className="text-[11px] text-slate-500 flex items-center gap-1.5">
          <Info className="w-3.5 h-3.5 shrink-0" />
          API keys and provider secrets are never exposed to the browser. Runtime model selection is managed in backend/.env.
        </p>
      </div>

      <div className="surface-card rounded-xl divide-y divide-brand-border">
        <div className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">
          Per-User AI Assistant Access
        </div>
        {Object.entries(data?.users || {}).map(([uname, pol]) => {
          const isAdmin = pol.role === "Admin";
          return (
            <div key={uname} className="p-4 flex items-center justify-between gap-4 text-xs">
              <div>
                <p className="font-medium text-slate-900 dark:text-slate-100">{uname}</p>
                <p className="text-slate-500">Role: {pol.role}</p>
              </div>
              <button
                disabled={isAdmin}
                onClick={() => toggleLlm(uname, pol.llm_access_enabled)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition cursor-pointer disabled:opacity-50 ${
                  pol.llm_access_enabled
                    ? "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-400"
                    : "bg-red-50 text-red-700 border-red-200 dark:bg-red-950/40 dark:text-red-400"
                }`}
              >
                <Cpu className="w-3.5 h-3.5" />
                {pol.llm_access_enabled ? "Allowed" : "Blocked"}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
