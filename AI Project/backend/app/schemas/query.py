from typing import List, Optional, Literal
from pydantic import BaseModel, Field


class QueryFilters(BaseModel):
    categories: Optional[List[str]] = Field(None, description="Filter by topic categories (e.g. hr, finance, engineering, operations)")
    file_types: Optional[List[str]] = Field(None, description="Filter by file extensions (e.g. pdf, docx, md, csv, txt)")
    filename_contains: Optional[str] = Field(None, description="Substring match on document filename")
    min_chunks: Optional[int] = Field(None, ge=1, description="Minimum chunk count")
    date_from: Optional[str] = Field(None, description="ISO date lower bound (YYYY-MM-DD)")
    date_to: Optional[str] = Field(None, description="ISO date upper bound (YYYY-MM-DD)")
    match_mode: Literal["AND", "OR"] = Field("AND", description="Combine active filter conditions with AND or OR")


class QueryRequest(BaseModel):
    query: str = Field(..., description="The query to search against the knowledge base")
    top_k: int = Field(5, ge=1, le=20, description="Number of results to retrieve")
    session_id: Optional[str] = Field(None, description="Optional unique identifier for the conversation session")
    filters: Optional[QueryFilters] = Field(None, description="Optional condition-based search filters")


class SourceCitation(BaseModel):
    id: str
    content: str
    filename: str
    page: int
    similarity: float


class QueryResponse(BaseModel):
    answer: str
    sources: List[SourceCitation]
    session_id: Optional[str] = None
    suggestions: List[str] = Field(default_factory=list)
