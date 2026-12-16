import { useState, useEffect } from "react";
import { RefreshCw, CheckCircle2, XCircle, Database, Clock, Activity } from "lucide-react";
import { fetchAnalyticsStats } from "../../services/api";
import type { AnalyticsStats } from "../../services/api";
import { PageHeader, StatusBadge, MetricCard, LoadingState, ErrorState, EmptyState } from "../ui/Primitives";

export function AdminAuditPage() {
  const [stats, setStats] = useState<AnalyticsStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<"ALL" | "DENIED" | "SUCCESS">("ALL");
  const [userFilter, setUserFilter] = useState("");
  const [eventFilter, setEventFilter] = useState("");

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      setStats(await fetchAnalyticsStats());
    } catch (err: any) {
      setError(err.message || "Failed to load audit logs.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  if (loading) return <LoadingState message="Loading security audit log..." />;
  if (error) return <div className="p-6"><ErrorState message={error} onRetry={load} /></div>;

  const logs = (stats?.recent_audit_logs || []).filter((l) => {
    const sOk = statusFilter === "ALL" || l.status === statusFilter;
    const uOk = !userFilter.trim() || l.username.toLowerCase().includes(userFilter.toLowerCase());
    const eOk = !eventFilter.trim() || l.event_type.toLowerCase().includes(eventFilter.toLowerCase());
    return sOk && uOk && eOk;
  });

  return (
    <div className="flex-1 overflow-y-auto p-6 lg:p-8 max-w-6xl mx-auto w-full space-y-6 animate-fade-in">
      <PageHeader
        title="Security Audit"
        description="Inspect authentication events, blocked prompt injections, Output DLP interceptions, and policy updates."
        actions={
          <button
            onClick={load}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-brand-border bg-brand-card text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
          </button>
        }
      />

      <div className="flex flex-col sm:flex-row gap-3">
        <input
          type="text"
          value={userFilter}
          onChange={(e) => setUserFilter(e.target.value)}
          placeholder="Filter by username..."
          className="flex-1 bg-brand-card border border-brand-border rounded-lg px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
        />
        <input
          type="text"
          value={eventFilter}
          onChange={(e) => setEventFilter(e.target.value)}
          placeholder="Filter by event type..."
          className="flex-1 bg-brand-card border border-brand-border rounded-lg px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
        />
        <div className="flex items-center gap-1">
          {(["ALL", "DENIED", "SUCCESS"] as const).map((st) => (
            <button
              key={st}
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-2 rounded-lg text-xs font-medium border cursor-pointer ${
                statusFilter === st
                  ? "bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300"
                  : "bg-brand-card text-slate-600 dark:text-slate-400 border-brand-border"
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      {logs.length === 0 ? (
        <EmptyState title="No matching audit events" description="Adjust your filters or check back after user activity." />
      ) : (
        <div className="surface-card rounded-xl overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800/60 border-b border-brand-border text-slate-500">
              <tr>
                <th className="px-4 py-3 font-semibold">Timestamp</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 font-semibold">Event</th>
                <th className="px-4 py-3 font-semibold">User</th>
                <th className="px-4 py-3 font-semibold">Resource / Target</th>
                <th className="px-4 py-3 font-semibold">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-brand-border">
              {logs.map((l, idx) => (
                <tr key={idx}>
                  <td className="px-4 py-3 text-slate-500 whitespace-nowrap">
                    {new Date(l.timestamp).toLocaleString()}
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge variant={l.status === "DENIED" ? "error" : "success"}>{l.status}</StatusBadge>
                  </td>
                  <td className="px-4 py-3 font-medium text-slate-900 dark:text-slate-100">{l.event_type}</td>
                  <td className="px-4 py-3 text-slate-700 dark:text-slate-300">
                    {l.username} ({l.role})
                  </td>
                  <td className="px-4 py-3 text-slate-600 dark:text-slate-400 max-w-[200px] truncate">{l.target}</td>
                  <td className="px-4 py-3 text-slate-500 max-w-[240px] truncate">{l.details || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export function AdminHealthPage() {
  const [healthy, setHealthy] = useState<boolean | null>(null);
  const [stats, setStats] = useState<AnalyticsStats | null>(null);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const [hRes, s] = await Promise.all([
        fetch("http://localhost:4000/health").then((r) => r.ok).catch(() => false),
        fetchAnalyticsStats().catch(() => null),
      ]);
      setHealthy(hRes);
      setStats(s);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  if (loading) return <LoadingState message="Checking system health..." />;

  const failedIngestions = (stats?.recent_ingestions || []).filter((i) => i.status === "failed").length;

  return (
    <div className="flex-1 overflow-y-auto p-6 lg:p-8 max-w-6xl mx-auto w-full space-y-6 animate-fade-in">
      <PageHeader
        title="System Health"
        description="Live backend service status, query latency, and ingestion reliability."
        actions={
          <button
            onClick={load}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-brand-border bg-brand-card text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Re-check
          </button>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard
          label="FastAPI Backend"
          value={healthy ? "Healthy" : "Unreachable"}
          icon={healthy ? <CheckCircle2 className="w-4 h-4 text-emerald-600" /> : <XCircle className="w-4 h-4 text-red-600" />}
        />
        <MetricCard
          label="SQLite & ChromaDB"
          value={stats ? "Connected" : "Unknown"}
          icon={<Database className="w-4 h-4" />}
        />
        <MetricCard
          label="Avg Query Latency"
          value={`${stats?.average_latency_ms || 0} ms`}
          icon={<Clock className="w-4 h-4" />}
        />
        <MetricCard
          label="Failed Ingestion Jobs"
          value={failedIngestions}
          icon={<Activity className="w-4 h-4" />}
        />
      </div>
    </div>
  );
}
