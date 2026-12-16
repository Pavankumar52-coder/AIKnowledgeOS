import { useState, useEffect } from "react";
import { UserPlus, Search, Trash2 } from "lucide-react";
import {
  fetchAccessPolicies,
  createUserAccount,
  deleteUserAccount,
  updateUserAccess,
} from "../../services/api";
import type { AccessPoliciesResponse } from "../../services/api";
import {
  PageHeader,
  StatusBadge,
  LoadingState,
  ErrorState,
  ConfirmDialog,
  UserAvatar,
} from "../ui/Primitives";
import { useToast } from "../ui/NotificationContext";

export default function AdminUsersPage() {
  const { notify } = useToast();
  const [data, setData] = useState<AccessPoliciesResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("ALL");

  const [newUsername, setNewUsername] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newRole, setNewRole] = useState("Viewer");
  const [creating, setCreating] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      setData(await fetchAccessPolicies());
    } catch (err: any) {
      setError(err.message || "Failed to load users.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newUsername.trim() || !newPassword) return;
    setCreating(true);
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
      await load();
      notify("success", "Employee account created.");
    } catch (err: any) {
      notify("error", err.message || "Failed to create user.");
    } finally {
      setCreating(false);
    }
  };

  const handleRoleChange = async (username: string, role: string) => {
    try {
      await updateUserAccess(username, { role });
      await load();
      notify("success", `Updated role for ${username} to ${role}`);
    } catch (err: any) {
      notify("error", err.message || "Failed to update role.");
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteUserAccount(deleteTarget);
      await load();
      notify("success", `Deleted ${deleteTarget}`);
    } catch (err: any) {
      notify("error", err.message || "Failed to delete user.");
    } finally {
      setDeleteTarget(null);
    }
  };

  if (loading) return <LoadingState message="Loading users..." />;
  if (error) return <div className="p-6"><ErrorState message={error} onRetry={load} /></div>;

  const users = Object.entries(data?.users || {}).filter(([name, pol]) => {
    const matchName = name.toLowerCase().includes(search.toLowerCase());
    const matchRole = roleFilter === "ALL" || pol.role === roleFilter;
    return matchName && matchRole;
  });

  return (
    <div className="flex-1 overflow-y-auto p-6 lg:p-8 max-w-6xl mx-auto w-full space-y-6 animate-fade-in">
      <PageHeader
        title="Users & Teams"
        description="Create employee accounts, assign roles, and manage workspace membership."
      />

      {/* Create User Form */}
      <form onSubmit={handleCreate} className="surface-card rounded-xl p-5 space-y-4">
        <h2 className="text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider flex items-center gap-2">
          <UserPlus className="w-4 h-4 text-indigo-600" />
          Add Employee Account
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <input
            type="text"
            placeholder="Full Name / Username"
            value={newUsername}
            onChange={(e) => setNewUsername(e.target.value)}
            required
            className="bg-brand-dark border border-brand-border rounded-lg px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-indigo-500"
          />
          <input
            type="password"
            placeholder="Initial Password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            required
            className="bg-brand-dark border border-brand-border rounded-lg px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-indigo-500"
          />
          <select
            value={newRole}
            onChange={(e) => setNewRole(e.target.value)}
            className="bg-brand-dark border border-brand-border rounded-lg px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
          >
            <option value="Viewer">Viewer</option>
            <option value="Editor">Editor</option>
            <option value="Admin">Admin</option>
          </select>
          <button
            type="submit"
            disabled={creating}
            className="bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-medium rounded-lg px-4 py-2 transition cursor-pointer"
          >
            {creating ? "Creating..." : "Create User"}
          </button>
        </div>
      </form>

      {/* Search & Filter */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search users..."
            className="w-full bg-brand-card border border-brand-border rounded-xl pl-9 pr-4 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-indigo-500"
          />
        </div>
        <select
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
          className="bg-brand-card border border-brand-border rounded-xl px-3 py-2 text-xs text-slate-700 dark:text-slate-200"
        >
          <option value="ALL">All Roles</option>
          <option value="Admin">Admin</option>
          <option value="Editor">Editor</option>
          <option value="Viewer">Viewer</option>
        </select>
      </div>

      {/* Users Table */}
      <div className="surface-card rounded-xl overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 dark:bg-slate-800/60 border-b border-brand-border text-slate-500">
            <tr>
              <th className="px-4 py-3 font-semibold">User</th>
              <th className="px-4 py-3 font-semibold">Role</th>
              <th className="px-4 py-3 font-semibold">Allowed Topics</th>
              <th className="px-4 py-3 font-semibold">LLM Access</th>
              <th className="px-4 py-3 font-semibold text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-brand-border">
            {users.map(([uname, pol]) => {
              const isAdminUser = pol.role === "Admin";
              return (
                <tr key={uname} className="hover:bg-slate-50 dark:hover:bg-slate-800/30">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2.5">
                      <UserAvatar name={uname} size="sm" />
                      <span className="font-medium text-slate-900 dark:text-slate-100">{uname}</span>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <select
                      disabled={isAdminUser}
                      value={pol.role}
                      onChange={(e) => handleRoleChange(uname, e.target.value)}
                      className="bg-brand-dark border border-brand-border rounded-md px-2 py-1 text-xs disabled:opacity-60"
                    >
                      <option value="Viewer">Viewer</option>
                      <option value="Editor">Editor</option>
                      <option value="Admin">Admin</option>
                    </select>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-1">
                      {pol.allowed_categories.map((c) => (
                        <StatusBadge key={c} variant="neutral">{c === "*" ? "All" : c}</StatusBadge>
                      ))}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge variant={pol.llm_access_enabled ? "success" : "error"}>
                      {pol.llm_access_enabled ? "Enabled" : "Blocked"}
                    </StatusBadge>
                  </td>
                  <td className="px-4 py-3 text-right">
                    {!isAdminUser && (
                      <button
                        onClick={() => setDeleteTarget(uname)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 transition cursor-pointer"
                        title="Delete user"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete employee account"
        description={`Are you sure you want to remove "${deleteTarget}"? They will lose all workspace and AI Assistant access immediately.`}
        confirmLabel="Delete user"
        destructive
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
