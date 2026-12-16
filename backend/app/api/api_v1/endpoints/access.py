import urllib.parse
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from app.api.api_v1.endpoints.auth import require_role
from app.services.access_control import access_control_service
from app.services.vector_db import vector_db_service
from app.services.analytics import analytics_service

router = APIRouter()


class UserCreate(BaseModel):
    username: str
    password: str
    role: str = "Viewer"
    allowed_categories: Optional[List[str]] = None
    llm_access_enabled: bool = True
    avatar: str = "2"


class UserAccessUpdate(BaseModel):
    role: Optional[str] = None
    allowed_categories: Optional[List[str]] = None
    allowed_documents: Optional[List[str]] = None
    llm_access_enabled: Optional[bool] = None


class DocumentAccessUpdate(BaseModel):
    allowed_roles: Optional[List[str]] = None
    allowed_users: Optional[List[str]] = None


@router.get("/me")
async def get_my_access(current_user: dict = Depends(require_role(["Admin", "Editor", "Viewer"]))):
    """
    Return the current user's effective permissions and LLM access status.
    """
    username = current_user.get("sub", "Unknown")
    role = current_user.get("role", "Viewer")
    policy = access_control_service.get_user_policy(username, role)
    return {
        "username": username,
        "role": role,
        "allowed_categories": policy.get("allowed_categories", []),
        "allowed_documents": policy.get("allowed_documents", []),
        "llm_access_enabled": access_control_service.can_use_llm(username, role),
    }


@router.get("/policies")
async def list_access_policies(_=Depends(require_role(["Admin"]))):
    """
    Admin-only: Retrieve all user and document access policies along with indexed documents.
    """
    policies = access_control_service.get_all_policies()
    indexed_docs = vector_db_service.list_documents()
    return {
        **policies,
        "indexed_documents": indexed_docs,
    }


@router.post("/users")
async def create_user_account(
    payload: UserCreate,
    current_user: dict = Depends(require_role(["Admin"]))
):
    """
    Admin-only: Create a new employee account with role, topic scope, and LLM access settings.
    """
    username = payload.username.strip()
    if not username or not payload.password:
        raise HTTPException(status_code=400, detail="Username and password are required.")
    try:
        created = access_control_service.create_user(
            username=username,
            password=payload.password,
            role=payload.role,
            allowed_categories=payload.allowed_categories,
            llm_access_enabled=payload.llm_access_enabled,
            avatar=payload.avatar,
        )
        analytics_service.log_audit_event(
            "USER_CREATE",
            current_user.get("sub", "Admin"),
            current_user.get("role", "Admin"),
            username,
            "SUCCESS",
            f"Role={payload.role}, LLM={payload.llm_access_enabled}",
        )
        return {"status": "success", "username": username, "user": created}
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.delete("/users/{username}")
async def delete_user_account(
    username: str,
    current_user: dict = Depends(require_role(["Admin"]))
):
    """
    Admin-only: Delete an employee account.
    """
    decoded_user = urllib.parse.unquote(username)
    if decoded_user == current_user.get("sub"):
        raise HTTPException(status_code=400, detail="Admin cannot delete their own active account.")
    try:
        access_control_service.delete_user(decoded_user)
        analytics_service.log_audit_event(
            "USER_DELETE",
            current_user.get("sub", "Admin"),
            current_user.get("role", "Admin"),
            decoded_user,
            "SUCCESS",
            "User account removed",
        )
        return {"status": "success", "message": f"Deleted user {decoded_user}"}
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))


@router.put("/users/{username}")
async def update_user_access(
    username: str,
    payload: UserAccessUpdate,
    current_user: dict = Depends(require_role(["Admin"]))
):
    """
    Admin-only: Update a user's topic categories, document grants, role, or LLM access toggle.
    """
    decoded_user = urllib.parse.unquote(username)
    if decoded_user == current_user.get("sub") and payload.llm_access_enabled is False:
        raise HTTPException(status_code=400, detail="Admin cannot disable their own LLM access.")

    updated = access_control_service.update_user_policy(
        username=decoded_user,
        role=payload.role,
        allowed_categories=payload.allowed_categories,
        allowed_documents=payload.allowed_documents,
        llm_access_enabled=payload.llm_access_enabled,
    )
    analytics_service.log_audit_event(
        "POLICY_UPDATE",
        current_user.get("sub", "Admin"),
        current_user.get("role", "Admin"),
        decoded_user,
        "SUCCESS",
        f"Updated user access policy",
    )
    return {"status": "success", "username": decoded_user, "policy": updated}


@router.put("/documents/{filename:path}")
async def update_document_access(
    filename: str,
    payload: DocumentAccessUpdate,
    current_user: dict = Depends(require_role(["Admin"]))
):
    """
    Admin-only: Assign which roles and specific users can access a given document.
    """
    decoded_filename = urllib.parse.unquote(filename)
    updated = access_control_service.update_document_policy(
        filename=decoded_filename,
        allowed_roles=payload.allowed_roles,
        allowed_users=payload.allowed_users,
    )
    analytics_service.log_audit_event(
        "DOC_POLICY_UPDATE",
        current_user.get("sub", "Admin"),
        current_user.get("role", "Admin"),
        decoded_filename,
        "SUCCESS",
        f"Allowed roles={updated.get('allowed_roles')}",
    )
    return {"status": "success", "filename": decoded_filename, "policy": updated}
