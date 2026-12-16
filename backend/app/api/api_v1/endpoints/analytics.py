from fastapi import APIRouter, Depends
from app.services.analytics import analytics_service
from app.api.api_v1.endpoints.auth import require_role

router = APIRouter()

@router.get("/stats")
async def get_analytics_stats(_ = Depends(require_role(["Admin"]))):
    """
    Expose dynamic summary statistics from analytics log histories.
    """
    return analytics_service.get_summary_stats()


@router.get("/audit")
async def get_security_audit_logs(_ = Depends(require_role(["Admin"]))):
    """
    Expose recent security and administrative audit events for Admin review.
    """
    return analytics_service.get_audit_logs(limit=50)
