"""
Automated RAG Evaluation Benchmark (Hit Rate@K, Mean Reciprocal Rank, and Latency).
Usage:
    python evaluate_rag.py --dataset eval_questions.json --top-k 5
"""
import argparse
import json
import os
import time
from typing import List, Dict, Any

from app.services.vector_db import vector_db_service
from app.services.reranker import reranker_service


DEFAULT_SAMPLE_DATASET = [
    {"query": "What is the employee leave policy?", "expected_keyword": "leave"},
    {"query": "How do I submit travel reimbursements?", "expected_keyword": "reimbursement"},
    {"query": "What are the Git release guidelines?", "expected_keyword": "git"},
]


def evaluate(dataset: List[Dict[str, Any]], top_k: int = 5) -> Dict[str, Any]:
    hits = 0
    mrr_sum = 0.0
    latencies = []

    for item in dataset:
        query = item["query"]
        expected_file = item.get("expected_filename")
        expected_kw = item.get("expected_keyword", "").lower()

        t0 = time.time()
        candidates = vector_db_service.hybrid_search(query, top_k=top_k)
        reranked = reranker_service.rerank(query, candidates, top_n=min(3, top_k))
        latencies.append((time.time() - t0) * 1000)

        matched_rank = None
        for idx, doc in enumerate(reranked, start=1):
            fname = doc.get("metadata", {}).get("filename", "")
            content = doc.get("content", "").lower()
            if (expected_file and expected_file == fname) or (expected_kw and expected_kw in content):
                matched_rank = idx
                break

        if matched_rank is not None:
            hits += 1
            mrr_sum += 1.0 / matched_rank

    total = max(len(dataset), 1)
    return {
        "total_questions": len(dataset),
        "hit_rate": round(hits / total, 4),
        "mrr": round(mrr_sum / total, 4),
        "avg_retrieval_latency_ms": round(sum(latencies) / total, 2),
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Evaluate RAG retrieval quality.")
    parser.add_argument("--dataset", type=str, default="", help="Path to JSON list of {query, expected_filename/expected_keyword}")
    parser.add_argument("--top-k", type=int, default=5)
    args = parser.parse_args()

    if args.dataset and os.path.exists(args.dataset):
        with open(args.dataset, "r", encoding="utf-8") as f:
            eval_data = json.load(f)
    else:
        eval_data = DEFAULT_SAMPLE_DATASET

    results = evaluate(eval_data, top_k=args.top_k)
    print(json.dumps(results, indent=2))
