import os
import json
from typing import Dict, List, Any, Optional
from app.core.logging import logger
from app.core.security import hash_password, verify_password

VALID_CATEGORIES = ["hr", "finance", "engineering", "operations"]
VALID_ROLES = ["Admin", "Editor", "Viewer"]


class AccessControlService:
    def __init__(self):
        self.policy_file = os.path.join(
            os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))),
            "access_policies.json"
        )
        self._policies = self._load_or_init_policies()

    def _default_policies(self) -> Dict[str, Any]:
        default_hash = hash_password("2026")
        return {
            "users": {
                "Pavankumar T": {
                    "role": "Admin",
                    "avatar": "1",
                    "password_hash": default_hash,
                    "allowed_categories": ["*"],
                    "allowed_documents": ["*"],
                    "llm_access_enabled": True,
                    "display_name": "Pavankumar T",
                    "email": "pavan.admin@company.local",
                    "department": "Executive Operations",
                    "employee_id": "DIR-7700",
                    "job_title": "System Administrator",
                },
                "Staff Editor": {
                    "role": "Editor",
                    "avatar": "3",
                    "password_hash": default_hash,
                    "allowed_categories": ["engineering", "operations"],
                    "allowed_documents": [],
                    "llm_access_enabled": True,
                    "display_name": "Staff Editor",
                    "email": "editor@company.local",
                    "department": "Engineering",
                    "employee_id": "EMP-0312",
                    "job_title": "Knowledge Editor",
                },
                "Staff Viewer": {
                    "role": "Viewer",
                    "avatar": "2",
                    "password_hash": default_hash,
                    "allowed_categories": ["operations"],
                    "allowed_documents": [],
                    "llm_access_enabled": True,
                    "display_name": "Staff Viewer",
                    "email": "viewer@company.local",
                    "department": "Operations",
                    "employee_id": "EMP-0424",
                    "job_title": "Staff Viewer",
                },
            },
            "documents": {}
        }

    def _load_or_init_policies(self) -> Dict[str, Any]:
        if os.path.exists(self.policy_file):
            try:
                with open(self.policy_file, "r", encoding="utf-8") as f:
                    data = json.load(f)
                if "users" in data and "documents" in data:
                    return data
            except Exception as e:
                logger.error(f"Failed to load access_policies.json, resetting defaults: {e}")

        defaults = self._default_policies()
        self._save_policies(defaults)
        return defaults

    def _save_policies(self, data: Optional[Dict[str, Any]] = None) -> None:
        target = data if data is not None else self._policies
        try:
            with open(self.policy_file, "w", encoding="utf-8") as f:
                json.dump(target, f, indent=2)
        except Exception as e:
            logger.error(f"Failed to save access_policies.json: {e}")

    def get_all_policies(self) -> Dict[str, Any]:
        safe_users = {}
        for uname, udata in self._policies.get("users", {}).items():
            safe_users[uname] = {k: v for k, v in udata.items() if k != "password_hash"}
        return {
            "users": safe_users,
            "documents": self._policies.get("documents", {}),
            "valid_categories": VALID_CATEGORIES,
            "valid_roles": VALID_ROLES,
        }

    def authenticate_user(self, username: str, password: str) -> Optional[Dict[str, Any]]:
        users = self._policies.get("users", {})
        user = users.get(username)
        if not user:
            return None
        pw_hash = user.get("password_hash")
        if not pw_hash:
            # Migrate legacy user record without hash to default code
            pw_hash = hash_password("2026")
            user["password_hash"] = pw_hash
            self._save_policies()
        if not verify_password(password, pw_hash):
            return None
        return {
            "username": username,
            "role": user.get("role", "Viewer"),
            "avatar": user.get("avatar", "2"),
        }

    def create_user(
        self,
        username: str,
        password: str,
        role: str = "Viewer",
        allowed_categories: Optional[List[str]] = None,
        llm_access_enabled: bool = True,
        avatar: str = "2",
    ) -> Dict[str, Any]:
        users = self._policies.setdefault("users", {})
        if username in users:
            raise ValueError(f"User '{username}' already exists.")
        if role not in VALID_ROLES:
            raise ValueError(f"Invalid role '{role}'. Must be one of {VALID_ROLES}.")

        cats = allowed_categories if allowed_categories is not None else (["*"] if role == "Admin" else ["operations"])
        new_user = {
            "role": role,
            "avatar": avatar,
            "password_hash": hash_password(password),
            "allowed_categories": cats,
            "allowed_documents": ["*"] if role == "Admin" else [],
            "llm_access_enabled": llm_access_enabled,
        }
        users[username] = new_user
        self._save_policies()
        logger.info(f"Created new user '{username}' with role '{role}'")
        return {k: v for k, v in new_user.items() if k != "password_hash"}

    def get_user_profile(self, username: str, fallback_role: str = "Viewer") -> Dict[str, Any]:
        users = self._policies.get("users", {})
        user = users.get(username, {})
        role = user.get("role", fallback_role)
        return {
            "username": username,
            "role": role,
            "avatar": user.get("avatar", "1" if role == "Admin" else "2"),
            "display_name": user.get("display_name") or username,
            "email": user.get("email") or f"{username.lower().replace(' ', '.')}@company.local",
            "department": user.get("department") or ("Executive Operations" if role == "Admin" else "General Staff"),
            "employee_id": user.get("employee_id") or ("DIR-7700" if role == "Admin" else "EMP-1000"),
            "job_title": user.get("job_title") or ("System Administrator" if role == "Admin" else role),
            "allowed_categories": user.get("allowed_categories", ["*"] if role == "Admin" else ["operations"]),
            "llm_access_enabled": bool(user.get("llm_access_enabled", True)),
        }

    def update_user_profile(
        self,
        username: str,
        display_name: Optional[str] = None,
        email: Optional[str] = None,
        department: Optional[str] = None,
        employee_id: Optional[str] = None,
        job_title: Optional[str] = None,
        avatar: Optional[str] = None,
    ) -> Dict[str, Any]:
        users = self._policies.setdefault("users", {})
        user = users.setdefault(username, self.get_user_policy(username))
        if display_name is not None:
            user["display_name"] = display_name.strip()
        if email is not None:
            user["email"] = email.strip()
        if department is not None:
            user["department"] = department.strip()
        if employee_id is not None:
            user["employee_id"] = employee_id.strip()
        if job_title is not None:
            user["job_title"] = job_title.strip()
        if avatar is not None:
            user["avatar"] = avatar
        self._save_policies()
        return self.get_user_profile(username, user.get("role", "Viewer"))

    def change_user_password(self, username: str, current_password: str, new_password: str) -> bool:
        if not self.authenticate_user(username, current_password):
            return False
        users = self._policies.get("users", {})
        if username in users:
            users[username]["password_hash"] = hash_password(new_password)
            self._save_policies()
            return True
        return False

    def delete_user(self, username: str) -> None:
        users = self._policies.get("users", {})
        if username not in users:
            raise ValueError(f"User '{username}' not found.")
        del users[username]
        self._save_policies()
        logger.info(f"Deleted user '{username}'")

    def get_user_policy(self, username: str, fallback_role: str = "Viewer") -> Dict[str, Any]:
        users = self._policies.get("users", {})
        if username in users:
            return users[username]
        return {
            "role": fallback_role,
            "allowed_categories": ["*"] if fallback_role == "Admin" else ["operations"],
            "allowed_documents": ["*"] if fallback_role == "Admin" else [],
            "llm_access_enabled": True,
        }

    def can_use_llm(self, username: str, role: str = "Viewer") -> bool:
        if role == "Admin":
            return True
        policy = self.get_user_policy(username, role)
        return bool(policy.get("llm_access_enabled", True))

    def can_access_document(
        self,
        username: str,
        role: str,
        filename: str,
        category: Optional[str] = None
    ) -> bool:
        if role == "Admin":
            return True

        user_policy = self.get_user_policy(username, role)
        allowed_docs = user_policy.get("allowed_documents", [])
        if "*" in allowed_docs or filename in allowed_docs:
            return True

        doc_policies = self._policies.get("documents", {})
        if filename in doc_policies:
            doc_policy = doc_policies[filename]
            allowed_roles = doc_policy.get("allowed_roles", ["Admin"])
            allowed_users = doc_policy.get("allowed_users", [])
            if username in allowed_users or role in allowed_roles:
                return True
            return False

        # Fallback to category/topic-level access
        allowed_categories = user_policy.get("allowed_categories", [])
        if "*" in allowed_categories:
            return True
        if category and category.lower() in [c.lower() for c in allowed_categories]:
            return True

        return False

    def update_user_policy(
        self,
        username: str,
        role: Optional[str] = None,
        allowed_categories: Optional[List[str]] = None,
        allowed_documents: Optional[List[str]] = None,
        llm_access_enabled: Optional[bool] = None,
    ) -> Dict[str, Any]:
        users = self._policies.setdefault("users", {})
        current = users.get(username, {
            "role": "Viewer",
            "allowed_categories": ["operations"],
            "allowed_documents": [],
            "llm_access_enabled": True,
        })

        if role is not None and role in VALID_ROLES:
            current["role"] = role
        if allowed_categories is not None:
            current["allowed_categories"] = allowed_categories
        if allowed_documents is not None:
            current["allowed_documents"] = allowed_documents
        if llm_access_enabled is not None:
            current["llm_access_enabled"] = llm_access_enabled

        users[username] = current
        self._save_policies()
        logger.info(f"Updated access policy for user '{username}': {current}")
        return current

    def update_document_policy(
        self,
        filename: str,
        allowed_roles: Optional[List[str]] = None,
        allowed_users: Optional[List[str]] = None,
    ) -> Dict[str, Any]:
        docs = self._policies.setdefault("documents", {})
        current = docs.get(filename, {
            "allowed_roles": ["Admin"],
            "allowed_users": [],
        })

        if allowed_roles is not None:
            # Admin always retains access
            roles = list(dict.fromkeys(["Admin"] + [r for r in allowed_roles if r in VALID_ROLES]))
            current["allowed_roles"] = roles
        if allowed_users is not None:
            current["allowed_users"] = list(dict.fromkeys(allowed_users))

        docs[filename] = current
        self._save_policies()
        logger.info(f"Updated document access policy for '{filename}': {current}")
        return current

    def remove_document_policy(self, filename: str) -> None:
        docs = self._policies.get("documents", {})
        if filename in docs:
            del docs[filename]
            self._save_policies()


access_control_service = AccessControlService()
