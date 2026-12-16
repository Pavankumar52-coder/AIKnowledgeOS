import { useState, useEffect } from "react";
import { Users, FileText, AlertTriangle, MessageSquare, ShieldAlert, CheckCircle2 } from "lucide-react";
import { fetchAnalyticsStats, fetchAccessPolicies } from "../../services/api";
import type { AnalyticsStats, AccessPoliciesResponse } from "../../services/api";
import { PageHeader, MetricCard, LoadingState, ErrorState, StatusBadge } from "../ui/Primitives";

export default function AdminOverview() {
  const [stats, setStats] = useState<AnalyticsStats | null>(null);
  const [policies, setPolicies] = useState<AccessPoliciesResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const [s, p] = await Promise.all([fetchAnalyticsStats(), fetchAccessPolicies()]);
      setStats(s);
      setPolicies(p);
    } catch (err: any) {
      setError(err.message || "Failed to load admin overview.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  if (loading) return <LoadingState message="Loading admin overview..." />;
  if (error) return <div className="p-6"><ErrorState message={error} onRetry={load} /></div>;

  const totalUsers = policies ? Object.keys(policies.users).length : 0;
  const totalDocs = policies?.indexed_documents.length || 0;
  const failedIngestions = (stats?.recent_ingestions || []).filter((i) => i.status === "failed").length;
  const recentAudit = (stats?.recent_audit_logs || []).slice(0, 6);

  return (
    <div className="flex-1 overflow-y-auto p-6 lg:p-8 max-w-6xl mx-auto w-full space-y-6 animate-fade-in">
      <PageHeader
        title="Admin Overview"
        description="Real-time workspace metrics, indexed knowledge inventory, and recent security events."
        actions={<StatusBadge variant="success"><CheckCircle2 className="w-3 h-3" /> System Healthy</StatusBadge>}
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard
          label="Total Users"
          value={totalUsers}
          sublabel="Registered accounts"
          icon={<Users className="w-4 h-4" />}
        />
        <MetricCard
          label="Indexed Documents"
          value={totalDocs}
          sublabel="Active in ChromaDB & FTS5"
          icon={<FileText className="w-4 h-4" />}
        />
        <MetricCard
          label="Total Queries"
          value={stats?.total_queries || 0}
          sublabel={`Avg latency ${stats?.average_latency_ms || 0} ms`}
          icon={<MessageSquare className="w-4 h-4" />}
        />
        <MetricCard
          label="Failed Ingestions"
          value={failedIngestions}
          sublabel="From recent ingestion logs"
          icon={<AlertTriangle className="w-4 h-4" />}
        />
      </div>

      <div className="space-y-3">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 text-amber-600" />
          Recent Security Events
        </h2>
        <div className="surface-card rounded-xl divide-y divide-brand-border">
          {recentAudit.length === 0 ? (
            <p className="p-6 text-center text-xs text-slate-500">No security events recorded yet.</p>
          ) : (
            recentAudit.map((ev, idx) => (
              <div key={idx} className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2.5 min-w-0">
                  <StatusBadge variant={ev.status === "DENIED" ? "error" : "success"}>{ev.status}</StatusBadge>
                  <span className="font-semibold text-slate-800 dark:text-slate-200">{ev.event_type}</span>
                  <span className="text-slate-500 truncate">
                    {ev.username} ({ev.role}) → {ev.target}
                  </span>
                </div>
                <span className="text-[11px] text-slate-500 shrink-0">
                  {new Date(ev.timestamp).toLocaleString()}
                </span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
