import os
import time
import json
import hmac
import hashlib
import base64
from app.core.config import settings

SECRET_KEY = settings.SECRET_KEY

def base64url_encode(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b'=').decode('utf-8')

def base64url_decode(data: str) -> bytes:
    padding = '=' * (4 - (len(data) % 4))
    return base64.urlsafe_b64decode(data + padding)

def create_access_token(payload: dict, expires_in: int = 14400) -> str:
    """
    Generate an HS256 signed JSON Web Token (JWT).
    Default expiry time: 4 hours.
    """
    header = {"alg": "HS256", "typ": "JWT"}
    header_json = json.dumps(header, separators=(',', ':')).encode('utf-8')
    
    payload_copy = payload.copy()
    payload_copy["exp"] = int(time.time()) + expires_in
    payload_json = json.dumps(payload_copy, separators=(',', ':')).encode('utf-8')
    
    unsigned_token = base64url_encode(header_json) + "." + base64url_encode(payload_json)
    signature = hmac.new(SECRET_KEY.encode('utf-8'), unsigned_token.encode('utf-8'), hashlib.sha256).digest()
    
    return unsigned_token + "." + base64url_encode(signature)

def decode_access_token(token: str) -> dict | None:
    """
    Verify signature and decode access token payloads.
    """
    try:
        parts = token.split(".")
        if len(parts) != 3:
            return None
        
        unsigned_token = parts[0] + "." + parts[1]
        signature_provided = base64url_decode(parts[2])
        
        expected_signature = hmac.new(SECRET_KEY.encode('utf-8'), unsigned_token.encode('utf-8'), hashlib.sha256).digest()
        
        if not hmac.compare_digest(signature_provided, expected_signature):
            return None
        
        payload = json.loads(base64url_decode(parts[1]).decode('utf-8'))
        
        # Validate token expiration
        if payload.get("exp", 0) < time.time():
            return None
            
        return payload
    except Exception:
        return None

def hash_password(password: str) -> str:
    """
    Hash passwords securely using PBKDF2-SHA256.
    """
    salt = os.urandom(16)
    pw_hash = hashlib.pbkdf2_hmac('sha256', password.encode('utf-8'), salt, 100000)
    return base64.b64encode(salt + pw_hash).decode('utf-8')

def verify_password(password: str, hashed: str) -> bool:
    """
    Verify incoming password credentials against hashes.
    """
    try:
        decoded = base64.b64decode(hashed.encode('utf-8'))
        salt = decoded[:16]
        pw_hash = decoded[16:]
        check_hash = hashlib.pbkdf2_hmac('sha256', password.encode('utf-8'), salt, 100000)
        return hmac.compare_digest(pw_hash, check_hash)
    except Exception:
        return False
