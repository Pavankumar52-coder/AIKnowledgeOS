import os
from datetime import datetime
from typing import List, Dict, Any, Optional


def _parse_iso_ts(date_str: Optional[str], end_of_day: bool = False) -> Optional[float]:
    if not date_str:
        return None
    try:
        dt = datetime.fromisoformat(date_str.strip())
        if end_of_day and len(date_str.strip()) <= 10:
            dt = dt.replace(hour=23, minute=59, second=59)
        return dt.timestamp()
    except Exception:
        return None


def filter_documents_by_conditions(
    docs: List[Dict[str, Any]],
    categories: Optional[List[str]] = None,
    file_types: Optional[List[str]] = None,
    filename_contains: Optional[str] = None,
    min_chunks: Optional[int] = None,
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    match_mode: str = "AND",
) -> List[Dict[str, Any]]:
    """
    Applies condition-based filtering (AND / OR) across document metadata.
    """
    norm_cats = [c.strip().lower() for c in (categories or []) if c and c.strip()]
    norm_exts = [
        ("." + e.strip().lower().lstrip(".")) for e in (file_types or []) if e and e.strip()
    ]
    fn_sub = (filename_contains or "").strip().lower()
    ts_from = _parse_iso_ts(date_from, end_of_day=False)
    ts_to = _parse_iso_ts(date_to, end_of_day=True)

    has_any_condition = bool(
        norm_cats or norm_exts or fn_sub or (min_chunks is not None) or (ts_from is not None) or (ts_to is not None)
    )
    if not has_any_condition:
        return docs

    use_or = (match_mode or "AND").upper() == "OR"
    matched = []

    for d in docs:
        fname = d.get("filename", "")
        ext = os.path.splitext(fname)[1].lower()
        cat = (d.get("category") or "operations").lower()
        chunks = int(d.get("chunk_count", 0))
        added_at = float(d.get("added_at", 0.0))

        checks: List[bool] = []
        if norm_cats:
            checks.append(cat in norm_cats)
        if norm_exts:
            checks.append(ext in norm_exts)
        if fn_sub:
            checks.append(fn_sub in fname.lower())
        if min_chunks is not None:
            checks.append(chunks >= min_chunks)
        if ts_from is not None:
            checks.append(added_at >= ts_from)
        if ts_to is not None:
            checks.append(added_at <= ts_to)

        passed = any(checks) if use_or else all(checks)
        if passed:
            matched.append(d)

    return matched
