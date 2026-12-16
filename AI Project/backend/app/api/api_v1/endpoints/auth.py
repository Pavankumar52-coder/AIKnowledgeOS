from fastapi import APIRouter, HTTPException, Cookie, Response, Depends, Request
from typing import Optional, List
from pydantic import BaseModel
from app.core.security import create_access_token, decode_access_token
from app.services.access_control import access_control_service
from app.services.session_manager import session_manager
from app.services.analytics import analytics_service

router = APIRouter()


class LoginPayload(BaseModel):
    username: str
    password: str


class UserResponse(BaseModel):
    username: str
    role: str
    avatar: str


class ProfileUpdatePayload(BaseModel):
    display_name: Optional[str] = None
    email: Optional[str] = None
    department: Optional[str] = None
    employee_id: Optional[str] = None
    job_title: Optional[str] = None
    avatar: Optional[str] = None


class PasswordChangePayload(BaseModel):
    current_password: str
    new_password: str


def get_current_user(token: Optional[str] = Cookie(None)) -> dict:
    """
    Dependency checking JWT token signatures from HttpOnly request cookies
    and verifying active server-side session state (revocation check).
    """
    if not token:
        raise HTTPException(status_code=401, detail="Session expired. Please sign in.")

    payload = decode_access_token(token)
    if not payload:
        raise HTTPException(status_code=401, detail="Invalid session credentials.")

    jti = payload.get("jti")
    if not session_manager.is_session_active(jti):
        raise HTTPException(status_code=401, detail="Session has been revoked or expired. Please sign in again.")

    return payload


def require_role(allowed_roles: List[str]):
    """
    Route dependency ensuring the logged in user belongs to the required role matrix.
    """
    def check_permissions(user: dict = Depends(get_current_user)):
        if user.get("role") not in allowed_roles:
            raise HTTPException(status_code=403, detail="Access denied. Insufficient permissions.")
        return user
    return check_permissions


@router.post("/login", response_model=UserResponse)
async def login_user(payload: LoginPayload, request: Request, response: Response):
    """
    Verify login credentials, create a tracked server-side session, and issue an HttpOnly JWT cookie.
    """
    username = payload.username
    password = payload.password

    auth_user = access_control_service.authenticate_user(username, password)
    if not auth_user:
        raise HTTPException(status_code=401, detail="Authentication failed. Invalid username or password code.")

    effective_role = auth_user["role"]
    avatar = auth_user["avatar"]

    user_agent = request.headers.get("user-agent", "")
    client_ip = request.client.host if request.client else "127.0.0.1"
    jti = session_manager.create_session(username, user_agent=user_agent, ip_address=client_ip, expires_in=14400)

    token_data = {
        "sub": username,
        "role": effective_role,
        "avatar": avatar,
        "jti": jti,
    }

    jwt_token = create_access_token(token_data, expires_in=14400)

    response.set_cookie(
        key="token",
        value=jwt_token,
        httponly=True,
        max_age=14400,
        expires=14400,
        samesite="lax",
        secure=False,
    )

    analytics_service.log_audit_event(
        "USER_LOGIN", username, effective_role, client_ip, "SUCCESS",
        session_manager.list_user_sessions(username, current_jti=jti)[0]["device_info"]
    )

    return UserResponse(
        username=username,
        role=effective_role,
        avatar=avatar,
    )


@router.post("/logout")
async def logout_user(response: Response, token: Optional[str] = Cookie(None)):
    """
    Revoke server-side session and clear HttpOnly JWT cookie.
    """
    if token:
        payload = decode_access_token(token)
        if payload and payload.get("jti"):
            session_manager.revoke_session(payload["jti"], payload.get("sub", ""))

    response.delete_cookie(
        key="token",
        samesite="lax",
        secure=False,
    )
    return {"status": "success", "message": "Successfully signed out."}


@router.get("/verify", response_model=UserResponse)
async def verify_session(user: dict = Depends(get_current_user)):
    """
    Validate HttpOnly JWT cookie and active server-side session.
    """
    return UserResponse(
        username=user.get("sub", "Unknown"),
        role=user.get("role", "Viewer"),
        avatar=user.get("avatar", "1"),
    )


@router.get("/profile")
async def get_my_profile(user: dict = Depends(get_current_user)):
    """
    Return full account profile, role, topic permissions, and LLM access status.
    """
    username = user.get("sub", "Unknown")
    role = user.get("role", "Viewer")
    return access_control_service.get_user_profile(username, fallback_role=role)


@router.put("/profile")
async def update_my_profile(payload: ProfileUpdatePayload, user: dict = Depends(get_current_user)):
    """
    Persist account profile details on the backend.
    """
    username = user.get("sub", "Unknown")
    return access_control_service.update_user_profile(
        username=username,
        display_name=payload.display_name,
        email=payload.email,
        department=payload.department,
        employee_id=payload.employee_id,
        job_title=payload.job_title,
        avatar=payload.avatar,
    )


@router.post("/change-password")
async def change_my_password(payload: PasswordChangePayload, user: dict = Depends(get_current_user)):
    """
    Update current user's password after verifying their existing password.
    """
    username = user.get("sub", "Unknown")
    if len(payload.new_password) < 4:
        raise HTTPException(status_code=400, detail="New password must be at least 4 characters.")
    ok = access_control_service.change_user_password(username, payload.current_password, payload.new_password)
    if not ok:
        raise HTTPException(status_code=400, detail="Current password is incorrect.")
    analytics_service.log_audit_event("PASSWORD_CHANGE", username, user.get("role", "Viewer"), username, "SUCCESS", "Password updated")
    return {"status": "success", "message": "Password updated successfully."}


@router.get("/sessions")
async def list_my_sessions(user: dict = Depends(get_current_user)):
    """
    List all active signed-in devices/sessions for the current account ('Where You're Signed In').
    """
    username = user.get("sub", "Unknown")
    current_jti = user.get("jti")
    return session_manager.list_user_sessions(username, current_jti=current_jti)


@router.delete("/sessions/{jti}")
async def revoke_my_session(jti: str, user: dict = Depends(get_current_user)):
    """
    Sign out / revoke a specific active session by its jti.
    """
    username = user.get("sub", "Unknown")
    revoked = session_manager.revoke_session(jti, username)
    if not revoked:
        raise HTTPException(status_code=404, detail="Session not found.")
    analytics_service.log_audit_event("SESSION_REVOKED", username, user.get("role", "Viewer"), jti[:8], "SUCCESS", "Device signed out")
    return {"status": "success", "message": "Session revoked."}


@router.post("/sessions/revoke-others")
async def revoke_other_my_sessions(user: dict = Depends(get_current_user)):
    """
    Sign out of all other devices except the current session.
    """
    username = user.get("sub", "Unknown")
    current_jti = user.get("jti")
    count = session_manager.revoke_other_sessions(username, current_jti)
    return {"status": "success", "revoked_count": count}
