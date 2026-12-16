"""
Answer Quality, Faithfulness, Citation Accuracy, TTFT & End-to-End Latency Benchmark
Uses the configured LLM in backend/.env (NVIDIA NIM / OpenAI-compatible / Ollama).

Usage:
    python eval/run_answer_benchmark.py
"""
import asyncio
import json
import math
import os
import re
import shutil
import tempfile
import time
from typing import Any, Dict, List

os.environ.setdefault("USE_TF", "0")
os.environ.setdefault("TRANSFORMERS_NO_TF", "1")
os.environ.setdefault("HF_HUB_DISABLE_XET", "1")
os.environ.setdefault("HF_HUB_OFFLINE", "1")

from app.core.config import settings
from app.services.ingestion import IngestionService
from app.services.llm import llm_service


EVAL_DIR = os.path.dirname(os.path.abspath(__file__))
CORPUS_DIR = os.path.join(EVAL_DIR, "corpus")
DATASET_PATH = os.path.join(EVAL_DIR, "golden_100.json")


def percentile(values: List[float], p: float) -> float:
    if not values:
        return 0.0
    s = sorted(values)
    idx = min(len(s) - 1, max(0, int(math.ceil((p / 100.0) * len(s))) - 1))
    return round(s[idx], 2)


def select_stratified_questions(questions: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    targets = {
        "direct_factual": 10,
        "multi_chunk": 6,
        "cross_document": 6,
        "paraphrased_ambiguous": 4,
        "unanswerable": 4,
    }
    selected = []
    counts = {k: 0 for k in targets}
    for q in questions:
        qtype = q.get("type")
        if qtype in targets and counts[qtype] < targets[qtype]:
            selected.append(q)
            counts[qtype] += 1
    return selected


async def judge_answer(
    question: str,
    expected_answer: str,
    context_text: str,
    generated_answer: str,
    answerable: bool,
) -> Dict[str, Any]:
    if not answerable:
        lower = generated_answer.lower()
        abstained = any(
            phrase in lower
            for phrase in (
                "does not contain",
                "do not have",
                "don't have",
                "cannot find",
                "not available",
                "not mentioned",
                "no information",
                "not in the provided context",
                "unable to find",
            )
        )
        return {
            "faithfulness": 1.0 if abstained else 0.0,
            "answer_correctness": 1.0 if abstained else 0.0,
            "answer_relevancy": 1.0 if abstained else 0.5,
            "hallucinated": not abstained,
        }

    judge_prompt = (
        "You are a strict RAG evaluation judge. Score the Generated Answer from 0.0 to 1.0 on:\n"
        "- faithfulness: Is every claim in Generated Answer supported by Retrieved Context?\n"
        "- answer_correctness: Does Generated Answer match the key facts in Expected Answer?\n"
        "- answer_relevancy: Does Generated Answer directly address the Question?\n"
        "- hallucinated: true if Generated Answer invents facts not in Retrieved Context, else false.\n\n"
        f"Question: {question}\n"
        f"Expected Answer: {expected_answer}\n"
        f"Retrieved Context:\n{context_text[:2500]}\n\n"
        f"Generated Answer: {generated_answer}\n\n"
        'Respond ONLY with valid JSON: {"faithfulness": 0.0, "answer_correctness": 0.0, "answer_relevancy": 0.0, "hallucinated": false}'
    )
    raw = await llm_service.generate_response(
        judge_prompt,
        system_prompt="Return only strict JSON with keys faithfulness, answer_correctness, answer_relevancy, hallucinated."
    )
    try:
        match = re.search(r"\{.*\}", raw, flags=re.DOTALL)
        parsed = json.loads(match.group(0)) if match else {}
        return {
            "faithfulness": float(parsed.get("faithfulness", 0.0)),
            "answer_correctness": float(parsed.get("answer_correctness", 0.0)),
            "answer_relevancy": float(parsed.get("answer_relevancy", 0.0)),
            "hallucinated": bool(parsed.get("hallucinated", False)),
        }
    except Exception:
        return {
            "faithfulness": 0.0,
            "answer_correctness": 0.0,
            "answer_relevancy": 0.0,
            "hallucinated": True,
        }


async def run_benchmark() -> Dict[str, Any]:
    if not llm_service.api_key:
        raise RuntimeError("LLM_API_KEY is not configured in backend/.env")

    eval_chroma_dir = os.path.join(tempfile.gettempdir(), "eval_answer_chroma_db")
    if os.path.exists(eval_chroma_dir):
        shutil.rmtree(eval_chroma_dir, ignore_errors=True)
    settings.VECTOR_DB_DIR = eval_chroma_dir

    from app.services.vector_db import VectorDBService
    from app.services.reranker import reranker_service

    vdb = VectorDBService()
    vdb.db_path = os.path.join(tempfile.gettempdir(), "eval_answer_fts5.db")
    if os.path.exists(vdb.db_path):
        os.remove(vdb.db_path)
    vdb._init_fts_and_catalog()

    ingestion = IngestionService(chunk_size=500, chunk_overlap=80)
    all_chunks = []
    for fname in sorted(os.listdir(CORPUS_DIR)):
        all_chunks.extend(ingestion.process_document(os.path.join(CORPUS_DIR, fname), fname))
    vdb.add_documents(all_chunks)

    with open(DATASET_PATH, "r", encoding="utf-8") as f:
        all_questions = json.load(f)
    questions = select_stratified_questions(all_questions)

    ttft_list: List[float] = []
    e2e_list: List[float] = []
    faith_scores: List[float] = []
    correct_scores: List[float] = []
    relevancy_scores: List[float] = []
    citation_hits = 0
    citation_total = 0
    hallucinations = 0
    unanswerable_abstained = 0
    unanswerable_total = 0
    failed_queries = 0

    for item in questions:
        q = item["question"]
        t_start = time.perf_counter()

        candidates = vdb.hybrid_search(q, top_k=5)
        reranked = reranker_service.rerank(q, candidates, top_n=3)
        prompt = llm_service.build_rag_prompt(q, reranked)
        sys_prompt = llm_service.get_system_prompt()

        tokens: List[str] = []
        ttft_ms = None
        async for tok in llm_service.generate_stream(prompt, system_prompt=sys_prompt):
            if ttft_ms is None:
                ttft_ms = (time.perf_counter() - t_start) * 1000.0
            tokens.append(tok)

        e2e_ms = (time.perf_counter() - t_start) * 1000.0
        answer = "".join(tokens).strip()

        if not answer or answer.startswith("Error:"):
            failed_queries += 1
            continue

        if ttft_ms is not None:
            ttft_list.append(ttft_ms)
        e2e_list.append(e2e_ms)

        # Citation accuracy (for answerable questions)
        if item.get("answerable", False):
            citation_total += 1
            cited_files = {c.get("metadata", {}).get("filename", "") for c in reranked}
            if any(ef in cited_files for ef in item.get("expected_filenames", [])):
                citation_hits += 1
        else:
            unanswerable_total += 1

        context_text = "\n\n".join(
            f"[{c['metadata'].get('filename')}]: {c['content']}" for c in reranked
        )
        scores = await judge_answer(
            q,
            item.get("expected_answer", ""),
            context_text,
            answer,
            item.get("answerable", True),
        )
        faith_scores.append(scores["faithfulness"])
        correct_scores.append(scores["answer_correctness"])
        relevancy_scores.append(scores["answer_relevancy"])
        if scores["hallucinated"]:
            hallucinations += 1
        if not item.get("answerable", True) and not scores["hallucinated"]:
            unanswerable_abstained += 1

    evaluated = max(len(faith_scores), 1)
    return {
        "model": llm_service.model,
        "questions_tested": len(questions),
        "failed_queries": failed_queries,
        "error_rate_pct": round((failed_queries / max(len(questions), 1)) * 100, 2),
        "faithfulness_pct": round((sum(faith_scores) / evaluated) * 100, 2),
        "answer_correctness_pct": round((sum(correct_scores) / evaluated) * 100, 2),
        "answer_relevancy_pct": round((sum(relevancy_scores) / evaluated) * 100, 2),
        "citation_accuracy_pct": round((citation_hits / max(citation_total, 1)) * 100, 2),
        "hallucination_rate_pct": round((hallucinations / evaluated) * 100, 2),
        "unanswerable_abstention_pct": round((unanswerable_abstained / max(unanswerable_total, 1)) * 100, 2),
        "ttft_p50_ms": percentile(ttft_list, 50),
        "ttft_p95_ms": percentile(ttft_list, 95),
        "e2e_p50_ms": percentile(e2e_list, 50),
        "e2e_p95_ms": percentile(e2e_list, 95),
        "e2e_p99_ms": percentile(e2e_list, 99),
    }


if __name__ == "__main__":
    res = asyncio.run(run_benchmark())
    print(json.dumps(res, indent=2))
