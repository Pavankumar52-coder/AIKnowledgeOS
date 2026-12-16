import { PageHeader, MetricCard, StatusBadge } from "../ui/Primitives";

const RETRIEVAL_ROWS = [
  { config: "1. ChromaDB Vector Only", r5: "97.33%", p5: "27.47%", mrr10: "96.01%", ndcg10: "95.85%", cr: "96.00%", p50: "130.73 ms", p95: "197.09 ms", p99: "703.31 ms" },
  { config: "2. SQLite FTS5 BM25 Only", r5: "94.67%", p5: "26.93%", mrr10: "94.36%", ndcg10: "93.81%", cr: "94.67%", p50: "2.79 ms", p95: "4.14 ms", p99: "8.64 ms" },
  { config: "3. Hybrid Retrieval (RRF)", r5: "97.33%", p5: "27.47%", mrr10: "93.73%", ndcg10: "94.27%", cr: "96.00%", p50: "7.05 ms", p95: "9.94 ms", p99: "24.21 ms" },
  { config: "4. Hybrid RRF + Cross-Encoder", r5: "98.67%", p5: "28.00%", mrr10: "97.33%", ndcg10: "96.97%", cr: "98.67%", p50: "512.53 ms", p95: "757.82 ms", p99: "1412.23 ms", best: true },
];

export default function AdminEvaluationPage() {
  return (
    <div className="flex-1 overflow-y-auto p-6 lg:p-8 max-w-6xl mx-auto w-full space-y-6 animate-fade-in">
      <PageHeader
        title="Evaluation & Benchmarks"
        description="Measured retrieval, answer quality, security regression, and latency results from EVALUATION_REPORT.md."
        actions={<StatusBadge variant="info">Dataset: 100 Questions · 2026-12-14</StatusBadge>}
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard label="Best Recall@5 (RRF + Rerank)" value="98.67%" sublabel="75 answerable questions" />
        <MetricCard label="MRR@10 / nDCG@10" value="97.33% / 96.97%" sublabel="Stage-2 Cross-Encoder" />
        <MetricCard label="Citation Accuracy" value="100.0%" sublabel="Deterministic source check (n=30)" />
        <MetricCard label="Security & DLP Suite" value="14 / 14" sublabel="0 unauthorized leaks · 0 PII leaks" />
      </div>

      {/* 4-Way Comparison Table */}
      <div className="surface-card rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-brand-border flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              4-Way Retrieval Quality &amp; Latency Comparison
            </h2>
            <p className="text-xs text-slate-500">
              Models: BAAI/bge-base-en-v1.5 (CPU) + cross-encoder/ms-marco-MiniLM-L-6-v2 + SQLite FTS5
            </p>
          </div>
          <StatusBadge variant="success">Measured</StatusBadge>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800/60 border-b border-brand-border text-slate-500">
              <tr>
                <th className="px-4 py-3 font-semibold">Configuration</th>
                <th className="px-4 py-3 font-semibold">Recall@5</th>
                <th className="px-4 py-3 font-semibold">Precision@5</th>
                <th className="px-4 py-3 font-semibold">MRR@10</th>
                <th className="px-4 py-3 font-semibold">nDCG@10</th>
                <th className="px-4 py-3 font-semibold">Context Recall</th>
                <th className="px-4 py-3 font-semibold">p50</th>
                <th className="px-4 py-3 font-semibold">p95</th>
                <th className="px-4 py-3 font-semibold">p99</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-brand-border">
              {RETRIEVAL_ROWS.map((row) => (
                <tr key={row.config} className={row.best ? "bg-indigo-50/40 dark:bg-indigo-950/20 font-medium" : ""}>
                  <td className="px-4 py-3 text-slate-900 dark:text-slate-100">{row.config}</td>
                  <td className="px-4 py-3">{row.r5}</td>
                  <td className="px-4 py-3">{row.p5}</td>
                  <td className="px-4 py-3">{row.mrr10}</td>
                  <td className="px-4 py-3">{row.ndcg10}</td>
                  <td className="px-4 py-3">{row.cr}</td>
                  <td className="px-4 py-3 font-mono">{row.p50}</td>
                  <td className="px-4 py-3 font-mono">{row.p95}</td>
                  <td className="px-4 py-3 font-mono">{row.p99}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Answer Quality & E2E Latency */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="surface-card rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Answer Quality (30 Stratified Questions)
            </h3>
            <StatusBadge variant="neutral">nvidia/nemotron-3.5-lightning-30b-a3b</StatusBadge>
          </div>
          <div className="divide-y divide-brand-border text-xs">
            <div className="py-2 flex justify-between"><span className="text-slate-500">Citation Accuracy (Deterministic)</span><span className="font-semibold">100.0%</span></div>
            <div className="py-2 flex justify-between"><span className="text-slate-500">Unanswerable Abstention</span><span className="font-semibold">100.0% (4/4)</span></div>
            <div className="py-2 flex justify-between"><span className="text-slate-500">Faithfulness (LLM-as-Judge)</span><span className="font-semibold">51.72%</span></div>
            <div className="py-2 flex justify-between"><span className="text-slate-500">Answer Correctness (LLM-as-Judge)</span><span className="font-semibold">51.72%</span></div>
            <div className="py-2 flex justify-between"><span className="text-slate-500">Answer Relevancy (LLM-as-Judge)</span><span className="font-semibold">51.72%</span></div>
            <div className="py-2 flex justify-between"><span className="text-slate-500">Hallucination Rate (Judge + Fallbacks)</span><span className="font-semibold">20.69%</span></div>
          </div>
        </div>

        <div className="surface-card rounded-xl p-5 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Streaming Latency &amp; Ingestion Consistency
          </h3>
          <div className="divide-y divide-brand-border text-xs">
            <div className="py-2 flex justify-between"><span className="text-slate-500">TTFT (p50 / p95)</span><span className="font-mono font-semibold">5,241.93 ms / 13,806.46 ms</span></div>
            <div className="py-2 flex justify-between"><span className="text-slate-500">End-to-End Latency (p50 / p95)</span><span className="font-mono font-semibold">5,521.54 ms / 14,253.47 ms</span></div>
            <div className="py-2 flex justify-between"><span className="text-slate-500">Query Error Rate</span><span className="font-semibold">3.33% (1 / 30)</span></div>
            <div className="py-2 flex justify-between"><span className="text-slate-500">Ingestion Success Rate</span><span className="font-semibold text-emerald-600">100.0% (8 / 8 files)</span></div>
            <div className="py-2 flex justify-between"><span className="text-slate-500">Update Consistency (v1 → v2)</span><span className="font-semibold text-emerald-600">Passed</span></div>
            <div className="py-2 flex justify-between"><span className="text-slate-500">Stale Chunks After Deletion</span><span className="font-semibold text-emerald-600">0</span></div>
          </div>
        </div>
      </div>
    </div>
  );
}
