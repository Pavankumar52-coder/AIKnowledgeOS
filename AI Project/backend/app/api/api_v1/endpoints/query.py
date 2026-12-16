import uuid
import json
import time
import asyncio
from typing import Dict, Any, Optional, Tuple, List
from fastapi import APIRouter, HTTPException, Depends
from fastapi.responses import StreamingResponse
from app.schemas.query import QueryRequest, QueryResponse, SourceCitation
from app.services.vector_db import vector_db_service
from app.services.reranker import reranker_service
from app.services.llm import llm_service
from app.services.memory import memory_service
from app.services.analytics import analytics_service
from app.services.access_control import access_control_service
from app.services.security_guardrails import security_guardrails
from app.services.doc_filter import filter_documents_by_conditions
from app.core.rate_limit import query_rate_limiter
from app.api.api_v1.endpoints.auth import require_role
from app.core.logging import logger

router = APIRouter()


def expand_query_context(query: str, session_id: str, username: str) -> str:
    """
    Enhance prompt lookup using key terms from the active conversation context.
    """
    history = memory_service.get_history(session_id, username=username)
    if not history:
        return query

    lower_query = query.lower()
    pronouns = ["it", "this", "they", "those", "these", "details", "policy", "guide", "procedure", "how", "what"]
    if any(p in lower_query for p in pronouns):
        last_assistant = next((msg for msg in reversed(history) if msg.get("role") == "assistant"), None)
        if last_assistant:
            content = last_assistant.get("content", "")
            words = [w.strip(".,?!()\"'") for w in content.split() if len(w) > 4]
            keywords = list(dict.fromkeys(words))[:5]
            if keywords:
                expanded = query + " " + " ".join(keywords)
                logger.info(f"Expanded search query: '{expanded}'")
                return expanded
    return query


def generate_suggestions(chunks: list) -> list:
    """
    Generate 3 smart follow-up suggestions based on retrieval matches.
    """
    if not chunks:
        return [
            "What are the main company guidelines?",
            "Show office operational policies.",
            "Who should I contact for support?"
        ]

    categories = [c.get("metadata", {}).get("category") for c in chunks if c.get("metadata", {}).get("category")]
    best_cat = categories[0] if categories else "operations"

    suggestions = []
    if best_cat == "hr":
        suggestions.append("What are the employee holiday policies?")
        suggestions.append("Tell me about company sick leave rules.")
    elif best_cat == "finance":
        suggestions.append("How do I submit travel reimbursements?")
        suggestions.append("What is the billing & payroll process?")
    elif best_cat == "engineering":
        suggestions.append("Explain the Git and release code workflow.")
        suggestions.append("What are the primary database guidelines?")
    else:
        suggestions.append("Show company operational guidelines.")
        suggestions.append("What are safety compliance requirements?")

    filenames = list(dict.fromkeys([c.get("metadata", {}).get("filename", "document") for c in chunks]))
    if filenames:
        suggestions.append(f"Show more details from {filenames[0]}.")
    else:
        suggestions.append("Summarize the retrieved search matching sections.")

    return suggestions[:3]


async def _prepare_rag_context(
    payload: QueryRequest,
    current_user: dict
) -> Tuple[Optional[QueryResponse], Optional[Dict[str, Any]]]:
    """
    Shared non-blocking preparation pipeline for both standard and streaming queries:
    rate limit -> RBAC/LLM check -> input firewall -> access-filtered hybrid search ->
    restricted-topic check -> cross-encoder rerank -> post-retrieval assertion.
    Returns (early_response, prepared_context).
    """
    start_time = time.time()
    username = current_user.get("sub", "Unknown")
    role = current_user.get("role", "Viewer")
    session_id = payload.session_id or str(uuid.uuid4())

    query_rate_limiter.check(username)
    logger.info(f"Query from '{username}' ({role}): '{payload.query}' (session_id={session_id})")

    if not access_control_service.can_use_llm(username, role):
        latency = (time.time() - start_time) * 1000
        analytics_service.log_query(payload.query, latency, 0.0, session_id)
        analytics_service.log_audit_event(
            "QUERY_LLM_BLOCKED", username, role, payload.query[:80], "DENIED",
            "User LLM access disabled by Admin"
        )
        return QueryResponse(
            answer="You don't have access to use the AI Assistant. Please contact an administrator.",
            sources=[], session_id=session_id, suggestions=[]
        ), None

    is_safe_input, block_reason, event_type = security_guardrails.inspect_input(payload.query)
    if not is_safe_input:
        latency = (time.time() - start_time) * 1000
        analytics_service.log_query(payload.query, latency, 0.0, session_id)
        analytics_service.log_audit_event(
            event_type, username, role, payload.query[:80], "DENIED",
            block_reason or "Blocked by Input Firewall"
        )
        return QueryResponse(
            answer=block_reason or "Security block: Request denied.",
            sources=[], session_id=session_id, suggestions=[]
        ), None

    search_query = await asyncio.to_thread(expand_query_context, payload.query, session_id, username)

    all_docs = await asyncio.to_thread(vector_db_service.list_documents)
    accessible_docs = [
        d for d in all_docs
        if access_control_service.can_access_document(username, role, d["filename"], d.get("category"))
    ]
    restricted_filenames = [
        d["filename"] for d in all_docs
        if not access_control_service.can_access_document(username, role, d["filename"], d.get("category"))
    ]

    if payload.filters is not None:
        accessible_docs = filter_documents_by_conditions(
            accessible_docs,
            categories=payload.filters.categories,
            file_types=payload.filters.file_types,
            filename_contains=payload.filters.filename_contains,
            min_chunks=payload.filters.min_chunks,
            date_from=payload.filters.date_from,
            date_to=payload.filters.date_to,
            match_mode=payload.filters.match_mode,
        )

    accessible_filenames = [d["filename"] for d in accessible_docs]

    candidates = await asyncio.to_thread(
        vector_db_service.hybrid_search,
        search_query,
        payload.top_k,
        accessible_filenames
    )

    if restricted_filenames:
        best_accessible_sim = max((float(c.get("similarity", 0.0)) for c in candidates), default=0.0)
        restricted_hits = await asyncio.to_thread(
            vector_db_service.similarity_search,
            search_query,
            1,
            restricted_filenames
        )
        best_restricted_sim = float(restricted_hits[0].get("similarity", 0.0)) if restricted_hits else 0.0

        if (not candidates and best_restricted_sim >= 0.35) or (
            best_restricted_sim >= 0.55 and best_restricted_sim > best_accessible_sim + 0.1
        ):
            latency = (time.time() - start_time) * 1000
            analytics_service.log_query(payload.query, latency, 0.0, session_id)
            analytics_service.log_audit_event(
                "QUERY_RESTRICTED_TOPIC", username, role, payload.query[:80], "DENIED",
                f"Matched restricted document (sim={best_restricted_sim:.2f})"
            )
            return QueryResponse(
                answer="You don't have access to this topic. The requested information is in restricted documentation that your account cannot access. Please contact an administrator.",
                sources=[], session_id=session_id, suggestions=[]
            ), None

    if not candidates:
        latency = (time.time() - start_time) * 1000
        analytics_service.log_query(payload.query, latency, 0.0, session_id)
        return QueryResponse(
            answer="I could not find any relevant documentation in your accessible knowledge base. Please contact an administrator or upload source files.",
            sources=[], session_id=session_id, suggestions=[]
        ), None

    reranked_chunks = await asyncio.to_thread(reranker_service.rerank, search_query, candidates, 3)

    # Zero-Trust Post-Retrieval Assertion
    verified_chunks = []
    for chunk in reranked_chunks:
        fname = chunk.get("metadata", {}).get("filename", "")
        cat = chunk.get("metadata", {}).get("category")
        if access_control_service.can_access_document(username, role, fname, cat):
            verified_chunks.append(chunk)
        else:
            logger.critical(f"Post-retrieval assertion dropped unauthorized chunk '{fname}' for '{username}'")
            analytics_service.log_audit_event(
                "POST_RETRIEVAL_VIOLATION", username, role, fname, "DENIED",
                "Unauthorized chunk blocked before LLM prompt"
            )

    if not verified_chunks:
        latency = (time.time() - start_time) * 1000
        analytics_service.log_query(payload.query, latency, 0.0, session_id)
        return QueryResponse(
            answer="You don't have access to the requested documentation. Please contact an administrator.",
            sources=[], session_id=session_id, suggestions=[]
        ), None

    citations: List[SourceCitation] = []
    total_similarity = 0.0
    for doc in verified_chunks:
        sim = float(doc.get("similarity", 0.5))
        total_similarity += sim
        citations.append(
            SourceCitation(
                id=doc["id"],
                content=doc["content"],
                filename=doc["metadata"].get("filename", "Unknown"),
                page=int(doc["metadata"].get("page", 1)),
                similarity=sim,
            )
        )

    prompt = llm_service.build_rag_prompt(payload.query, verified_chunks)
    system_prompt = llm_service.get_system_prompt()
    history = await asyncio.to_thread(memory_service.get_history, session_id, 6, username)
    suggestions = generate_suggestions(verified_chunks)
    mean_relevance = total_similarity / len(verified_chunks)

    return None, {
        "start_time": start_time,
        "username": username,
        "role": role,
        "session_id": session_id,
        "prompt": prompt,
        "system_prompt": system_prompt,
        "history": history,
        "citations": citations,
        "suggestions": suggestions,
        "restricted_filenames": restricted_filenames,
        "mean_relevance": mean_relevance,
    }


@router.post("", response_model=QueryResponse)
async def query_knowledge_base(
    payload: QueryRequest,
    current_user: dict = Depends(require_role(["Admin", "Editor", "Viewer"]))
):
    """
    Standard RAG query endpoint with Zero-Trust access control and Output DLP.
    """
    try:
        early_resp, ctx = await _prepare_rag_context(payload, current_user)
        if early_resp is not None:
            return early_resp

        raw_answer = await llm_service.generate_response(
            ctx["prompt"],
            system_prompt=ctx["system_prompt"],
            history=ctx["history"]
        )

        is_safe_output, answer, dlp_reason = await asyncio.to_thread(
            security_guardrails.inspect_output_dlp,
            raw_answer,
            ctx["restricted_filenames"],
            vector_db_service,
        )

        latency_ms = (time.time() - ctx["start_time"]) * 1000
        if not is_safe_output:
            analytics_service.log_query(payload.query, latency_ms, 0.0, ctx["session_id"])
            analytics_service.log_audit_event(
                "OUTPUT_DLP_BLOCKED", ctx["username"], ctx["role"], payload.query[:80], "DENIED",
                dlp_reason or "Blocked by Output DLP"
            )
            return QueryResponse(
                answer=answer, sources=[], session_id=ctx["session_id"], suggestions=[]
            )

        await asyncio.to_thread(
            memory_service.add_message, ctx["session_id"], "user", payload.query, ctx["username"]
        )
        await asyncio.to_thread(
            memory_service.add_message,
            ctx["session_id"],
            "assistant",
            answer,
            ctx["username"],
            [c.model_dump() for c in ctx["citations"]],
        )
        analytics_service.log_query(payload.query, latency_ms, ctx["mean_relevance"], ctx["session_id"])

        return QueryResponse(
            answer=answer,
            sources=ctx["citations"],
            session_id=ctx["session_id"],
            suggestions=ctx["suggestions"],
        )
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error executing query pipeline: {str(e)}")
        raise HTTPException(status_code=500, detail=f"An error occurred while answering your query: {str(e)}")


@router.post("/stream")
async def query_knowledge_base_stream(
    payload: QueryRequest,
    current_user: dict = Depends(require_role(["Admin", "Editor", "Viewer"]))
):
    """
    Streaming SSE RAG endpoint: streams tokens live, then enforces Output DLP and persists to SQLite.
    """
    early_resp, ctx = await _prepare_rag_context(payload, current_user)

    async def event_generator():
        if early_resp is not None:
            yield f"data: {json.dumps({'type': 'meta', 'session_id': early_resp.session_id, 'sources': [], 'suggestions': []})}\n\n"
            yield f"data: {json.dumps({'type': 'token', 'token': early_resp.answer})}\n\n"
            yield f"data: {json.dumps({'type': 'done'})}\n\n"
            return

        citations_dicts = [c.model_dump() for c in ctx["citations"]]
        yield f"data: {json.dumps({'type': 'meta', 'session_id': ctx['session_id'], 'sources': citations_dicts, 'suggestions': ctx['suggestions']})}\n\n"

        # If the user has restricted documents, buffer & verify full Output DLP BEFORE sending any tokens over the wire.
        # For unrestricted users (e.g. Admin), stream with sentence-level PII/secret redaction.
        if ctx["restricted_filenames"]:
            accumulated = []
            async for token in llm_service.generate_stream(
                ctx["prompt"],
                system_prompt=ctx["system_prompt"],
                history=ctx["history"]
            ):
                accumulated.append(token)

            raw_answer = "".join(accumulated).strip()
            is_safe_output, final_answer, dlp_reason = await asyncio.to_thread(
                security_guardrails.inspect_output_dlp,
                raw_answer,
                ctx["restricted_filenames"],
                vector_db_service,
            )

            latency_ms = (time.time() - ctx["start_time"]) * 1000
            if not is_safe_output:
                analytics_service.log_query(payload.query, latency_ms, 0.0, ctx["session_id"])
                analytics_service.log_audit_event(
                    "OUTPUT_DLP_BLOCKED", ctx["username"], ctx["role"], payload.query[:80], "DENIED",
                    dlp_reason or "Blocked by Pre-Wire Output DLP"
                )
                yield f"data: {json.dumps({'type': 'replace', 'answer': final_answer, 'sources': [], 'suggestions': []})}\n\n"
            else:
                # Stream verified chunks to preserve smooth typing UX
                words = final_answer.split(" ")
                for idx, word in enumerate(words):
                    piece = word if idx == len(words) - 1 else word + " "
                    yield f"data: {json.dumps({'type': 'token', 'token': piece})}\n\n"
                await asyncio.to_thread(
                    memory_service.add_message, ctx["session_id"], "user", payload.query, ctx["username"]
                )
                await asyncio.to_thread(
                    memory_service.add_message,
                    ctx["session_id"],
                    "assistant",
                    final_answer,
                    ctx["username"],
                    citations_dicts,
                )
                analytics_service.log_query(payload.query, latency_ms, ctx["mean_relevance"], ctx["session_id"])
        else:
            # Unrestricted user: stream sentence-by-sentence with pre-wire PII/secret redaction
            accumulated = []
            sentence_buf = ""
            async for token in llm_service.generate_stream(
                ctx["prompt"],
                system_prompt=ctx["system_prompt"],
                history=ctx["history"]
            ):
                sentence_buf += token
                if any(p in token for p in (".", "!", "?", "\n")) or len(sentence_buf) >= 120:
                    safe_chunk, _ = security_guardrails.redact_sensitive_output(sentence_buf)
                    accumulated.append(safe_chunk)
                    yield f"data: {json.dumps({'type': 'token', 'token': safe_chunk})}\n\n"
                    sentence_buf = ""

            if sentence_buf:
                safe_chunk, _ = security_guardrails.redact_sensitive_output(sentence_buf)
                accumulated.append(safe_chunk)
                yield f"data: {json.dumps({'type': 'token', 'token': safe_chunk})}\n\n"

            final_answer = "".join(accumulated).strip()
            latency_ms = (time.time() - ctx["start_time"]) * 1000
            await asyncio.to_thread(
                memory_service.add_message, ctx["session_id"], "user", payload.query, ctx["username"]
            )
            await asyncio.to_thread(
                memory_service.add_message,
                ctx["session_id"],
                "assistant",
                final_answer,
                ctx["username"],
                citations_dicts,
            )
            analytics_service.log_query(payload.query, latency_ms, ctx["mean_relevance"], ctx["session_id"])

        yield f"data: {json.dumps({'type': 'done'})}\n\n"

    return StreamingResponse(event_generator(), media_type="text/event-stream")


@router.get("/sessions")
async def list_chat_sessions(
    current_user: dict = Depends(require_role(["Admin", "Editor", "Viewer"]))
):
    username = current_user.get("sub", "Unknown")
    return await asyncio.to_thread(memory_service.list_sessions, username)


@router.get("/session/{session_id}")
async def get_chat_session_messages(
    session_id: str,
    current_user: dict = Depends(require_role(["Admin", "Editor", "Viewer"]))
):
    username = current_user.get("sub", "Unknown")
    return await asyncio.to_thread(memory_service.get_session_messages, session_id, username)


@router.delete("/session/{session_id}")
async def clear_chat_session(
    session_id: str,
    current_user: dict = Depends(require_role(["Admin", "Editor", "Viewer"]))
):
    username = current_user.get("sub", "Unknown")
    logger.info(f"Request to clear chat session: '{session_id}' by '{username}'")
    try:
        await asyncio.to_thread(memory_service.clear_session, session_id, username)
        return {
            "status": "success",
            "message": f"Successfully cleared history logs for session {session_id}"
        }
    except Exception as e:
        logger.error(f"Error clearing session {session_id}: {str(e)}")
        raise HTTPException(status_code=500, detail=f"Failed to clear session logs: {str(e)}")
