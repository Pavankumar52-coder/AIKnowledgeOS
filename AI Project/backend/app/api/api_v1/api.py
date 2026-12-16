from fastapi import APIRouter
from app.api.api_v1.endpoints import documents, query, wiki, analytics, auth, access

api_router = APIRouter()

api_router.include_router(auth.router, prefix="/auth", tags=["auth"])
api_router.include_router(documents.router, prefix="/documents", tags=["documents"])
api_router.include_router(query.router, prefix="/query", tags=["query"])
api_router.include_router(wiki.router, prefix="/wiki", tags=["wiki"])
api_router.include_router(analytics.router, prefix="/analytics", tags=["analytics"])
api_router.include_router(access.router, prefix="/access", tags=["access"])
