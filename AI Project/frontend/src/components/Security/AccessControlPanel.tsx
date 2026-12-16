import { useState, useEffect } from "react";
import { Shield, Users, FileLock2, Check, Loader2, AlertCircle, Cpu, UserPlus, Trash2 } from "lucide-react";
import {
  fetchAccessPolicies,
  updateUserAccess,
  updateDocumentAccess,
  createUserAccount,
  deleteUserAccount,
} from "../../services/api";
import type { AccessPoliciesResponse } from "../../services/api";

export default function AccessControlPanel() {
  const [data, setData] = useState<AccessPoliciesResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [newUsername, setNewUsername] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newRole, setNewRole] = useState("Viewer");
  const [creating, setCreating] = useState(false);

  const loadPolicies = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchAccessPolicies();
      setData(res);
    } catch (err: any) {
      setError(err.message || "Failed to load access policies.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPolicies();
  }, []);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2500);
  };

  const handleToggleLlm = async (username: string, currentVal: boolean) => {
    setSavingKey(`user-llm-${username}`);
    try {
      await updateUserAccess(username, { llm_access_enabled: !currentVal });
      await loadPolicies();
      showToast(`Updated AI Assistant access for ${username}`);
    } catch (err: any) {
      setError(err.message || "Failed to update LLM access");
    } finally {
      setSavingKey(null);
    }
  };

  const handleToggleCategory = async (username: string, category: string, currentCats: string[]) => {
    setSavingKey(`user-cat-${username}`);
    let updated: string[];
    if (category === "*") {
      updated = currentCats.includes("*") ? ["operations"] : ["*"];
    } else {
      const base = currentCats.filter((c) => c !== "*");
      updated = base.includes(category)
        ? base.filter((c) => c !== category)
        : [...base, category];
    }
    try {
      await updateUserAccess(username, { allowed_categories: updated });
      await loadPolicies();
      showToast(`Updated topic permissions for ${username}`);
    } catch (err: any) {
      setError(err.message || "Failed to update categories");
    } finally {
      setSavingKey(null);
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newUsername.trim() || !newPassword) return;
    setCreating(true);
    setError(null);
    try {
      await createUserAccount({
        username: newUsername.trim(),
        password: newPassword,
        role: newRole,
        allowed_categories: newRole === "Admin" ? ["*"] : ["operations"],
        llm_access_enabled: true,
      });
      setNewUsername("");
      setNewPassword("");
      setNewRole("Viewer");
      await loadPolicies();
      showToast("Employee account created");
    } catch (err: any) {
      setError(err.message || "Failed to create user");
    } finally {
      setCreating(false);
    }
  };

  const handleDeleteUser = async (username: string) => {
    if (!confirm(`Delete employee account "${username}"?`)) return;
    setSavingKey(`del-${username}`);
    try {
      await deleteUserAccount(username);
      await loadPolicies();
      showToast(`Deleted user ${username}`);
    } catch (err: any) {
      setError(err.message || "Failed to delete user");
    } finally {
      setSavingKey(null);
    }
  };

  const handleToggleDocRole = async (filename: string, role: string, currentRoles: string[]) => {
    if (role === "Admin") return; // Admin always has access
    setSavingKey(`doc-${filename}`);
    const updated = currentRoles.includes(role)
      ? currentRoles.filter((r) => r !== role)
      : [...currentRoles, role];
    try {
      await updateDocumentAccess(filename, { allowed_roles: updated });
      await loadPolicies();
      showToast(`Updated role access for ${filename}`);
    } catch (err: any) {
      setError(err.message || "Failed to update document policy");
    } finally {
      setSavingKey(null);
    }
  };

  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center p-8">
        <Loader2 className="w-6 h-6 text-brand-primary animate-spin" />
      </div>
    );
  }

  return (
    <div className="flex-1 p-8 overflow-y-auto max-w-6xl mx-auto w-full space-y-8 animate-fade-in">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-wide text-slate-800 dark:text-slate-100 uppercase flex items-center gap-2.5">
            <Shield className="w-5 h-5 text-brand-primary" />
            Access Control & LLM Guardrails
          </h1>
          <p className="text-slate-500 text-xs mt-1">
            Configure user permissions, topic scopes, and AI Assistant access. Restricted topics are blocked at retrieval and denied by the LLM.
          </p>
        </div>

        {toast && (
          <div className="flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-500 text-xs font-semibold">
            <Check className="w-4 h-4" />
            {toast}
          </div>
        )}
      </div>

      {error && (
        <div className="flex items-center gap-2 p-4 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-xs">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Create Employee Account Form */}
      <form onSubmit={handleCreateUser} className="glass-panel rounded-2xl p-5 space-y-4">
        <h2 className="text-[11px] font-bold text-slate-400 tracking-wider uppercase flex items-center gap-2">
          <UserPlus className="w-4 h-4 text-brand-primary" />
          Add Employee Account
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <input
            type="text"
            placeholder="Full Name / Username"
            value={newUsername}
            onChange={(e) => setNewUsername(e.target.value)}
            required
            className="bg-brand-dark border border-brand-border rounded-xl px-3.5 py-2 text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:border-brand-primary"
          />
          <input
            type="password"
            placeholder="Access Code / Password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            required
            className="bg-brand-dark border border-brand-border rounded-xl px-3.5 py-2 text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:border-brand-primary"
          />
          <select
            value={newRole}
            onChange={(e) => setNewRole(e.target.value)}
            className="bg-brand-dark border border-brand-border rounded-xl px-3.5 py-2 text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:border-brand-primary"
          >
            <option value="Viewer">Viewer</option>
            <option value="Editor">Editor</option>
            <option value="Admin">Admin</option>
          </select>
          <button
            type="submit"
            disabled={creating}
            className="bg-brand-primary text-slate-950 font-bold text-xs uppercase tracking-wider rounded-xl px-4 py-2 hover:opacity-90 disabled:opacity-50 transition cursor-pointer"
          >
            {creating ? "Creating..." : "Create User"}
          </button>
        </div>
      </form>

      {/* User & LLM Permissions Section */}
      <div className="space-y-4">
        <h2 className="text-[11px] font-bold text-slate-400 tracking-wider uppercase flex items-center gap-2">
          <Users className="w-4 h-4 text-brand-primary" />
          User Topic & AI Assistant Access
        </h2>

        <div className="grid grid-cols-1 gap-4">
          {data &&
            Object.entries(data.users).map(([username, policy]) => {
              const isAdmin = policy.role === "Admin";
              return (
                <div
                  key={username}
                  className="glass-panel rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2.5">
                      <span className="font-bold text-sm text-slate-800 dark:text-slate-100">
                        {username}
                      </span>
                      <span className="text-[10px] font-extrabold px-2.5 py-0.5 rounded-md bg-brand-primary/10 border border-brand-primary/20 text-brand-primary uppercase">
                        {policy.role}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500">
                      {isAdmin
                        ? "Full unrestricted access to all documents, topics, and AI Assistant."
                        : "Restricted to selected topics and explicitly shared documents."}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-4">
                    {/* Topic Categories */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[10px] font-bold text-slate-400 uppercase mr-1">
                        Topics:
                      </span>
                      {data.valid_categories.map((cat) => {
                        const active =
                          policy.allowed_categories.includes("*") ||
                          policy.allowed_categories.includes(cat);
                        return (
                          <button
                            key={cat}
                            disabled={isAdmin || savingKey === `user-cat-${username}`}
                            onClick={() =>
                              handleToggleCategory(username, cat, policy.allowed_categories)
                            }
                            className={`px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase border transition cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${
                              active
                                ? "bg-brand-primary/15 text-brand-primary border-brand-primary/30"
                                : "bg-brand-dark/40 text-slate-400 border-brand-border hover:text-slate-200"
                            }`}
                          >
                            {cat}
                          </button>
                        );
                      })}
                    </div>

                    {/* LLM Access Toggle */}
                    <button
                      disabled={isAdmin || savingKey === `user-llm-${username}`}
                      onClick={() => handleToggleLlm(username, policy.llm_access_enabled)}
                      className={`flex items-center gap-2 px-3 py-1.5 rounded-xl text-[10px] font-bold uppercase border transition cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${
                        policy.llm_access_enabled
                          ? "bg-emerald-500/10 text-emerald-500 border-emerald-500/30"
                          : "bg-red-500/10 text-red-400 border-red-500/30"
                      }`}
                    >
                      <Cpu className="w-3.5 h-3.5" />
                      LLM: {policy.llm_access_enabled ? "Allowed" : "Blocked"}
                    </button>

                    {!isAdmin && (
                      <button
                        disabled={savingKey === `del-${username}`}
                        onClick={() => handleDeleteUser(username)}
                        title={`Delete ${username}`}
                        className="p-1.5 text-slate-400 hover:text-red-400 hover:bg-red-500/10 rounded-lg transition cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
        </div>
      </div>

      {/* Document-Level Access Overrides */}
      <div className="space-y-4">
        <h2 className="text-[11px] font-bold text-slate-400 tracking-wider uppercase flex items-center gap-2">
          <FileLock2 className="w-4 h-4 text-brand-primary" />
          Document-Level Role Permissions ({data?.indexed_documents.length || 0})
        </h2>

        {!data?.indexed_documents.length ? (
          <div className="glass-panel rounded-2xl p-8 text-center text-slate-500 text-xs">
            No documents indexed yet. Upload documents in the Document Library to configure per-document access.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {data.indexed_documents.map((doc) => {
              const docPolicy = data.documents[doc.filename];
              const allowedRoles = docPolicy?.allowed_roles || ["Admin"];
              return (
                <div
                  key={doc.filename}
                  className="glass-panel rounded-2xl p-5 flex flex-col justify-between gap-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h4 className="text-xs font-bold text-slate-800 dark:text-slate-200 truncate">
                        {doc.filename}
                      </h4>
                      <span className="text-[10px] text-slate-500 uppercase">
                        Topic: {doc.category || "operations"} • {docPolicy ? "Custom Rule" : "Category Default"}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 pt-3 border-t border-brand-border">
                    <span className="text-[10px] font-bold text-slate-400 uppercase mr-1">
                      Allowed Roles:
                    </span>
                    {data.valid_roles.map((r) => {
                      const active = allowedRoles.includes(r);
                      return (
                        <button
                          key={r}
                          disabled={r === "Admin" || savingKey === `doc-${doc.filename}`}
                          onClick={() => handleToggleDocRole(doc.filename, r, allowedRoles)}
                          className={`px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase border transition cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${
                            active
                              ? "bg-indigo-500/15 text-indigo-400 border-indigo-500/30"
                              : "bg-brand-dark/40 text-slate-400 border-brand-border hover:text-slate-200"
                          }`}
                        >
                          {r}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
