import { useState, useEffect } from "react";
import {
  ShieldCheck,
  Check,
  Laptop,
  LogOut,
  KeyRound,
  Shield,
  Cpu,
  Loader2,
  AlertCircle,
} from "lucide-react";
import {
  fetchMyProfile,
  updateMyProfile,
  changeMyPassword,
  fetchMySessions,
  revokeMySession,
  revokeOtherSessions,
} from "../../services/api";
import type { UserProfile, ActiveSession } from "../../services/api";

interface ProfileSettingsProps {
  onProfileUpdate?: () => void;
}

export default function ProfileSettings({ onProfileUpdate }: ProfileSettingsProps) {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [sessions, setSessions] = useState<ActiveSession[]>([]);
  const [loading, setLoading] = useState(true);

  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [jobTitle, setJobTitle] = useState("");
  const [dept, setDept] = useState("");
  const [empId, setEmpId] = useState("");
  const [avatar, setAvatar] = useState("1");

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [pwStatus, setPwStatus] = useState<{ type: "ok" | "err"; msg: string } | null>(null);

  const [success, setSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadData = async () => {
    setLoading(true);
    try {
      const [prof, sess] = await Promise.all([fetchMyProfile(), fetchMySessions()]);
      setProfile(prof);
      setSessions(sess);
      setDisplayName(prof.display_name);
      setEmail(prof.email);
      setJobTitle(prof.job_title);
      setDept(prof.department);
      setEmpId(prof.employee_id);
      setAvatar(prof.avatar);
    } catch (err: any) {
      setError(err.message || "Failed to load profile");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const updated = await updateMyProfile({
        display_name: displayName.trim(),
        email: email.trim(),
        job_title: jobTitle.trim(),
        department: dept.trim(),
        employee_id: empId.trim(),
        avatar,
      });
      setProfile(updated);
      localStorage.setItem("user_profile_name", updated.display_name);
      localStorage.setItem("user_profile_role", updated.role === "Admin" ? "System Administrator" : updated.role);
      localStorage.setItem("user_profile_dept", updated.department);
      localStorage.setItem("user_profile_id", updated.employee_id);
      localStorage.setItem("user_profile_avatar", updated.avatar);

      setSuccess(true);
      setTimeout(() => setSuccess(false), 2500);
      if (onProfileUpdate) onProfileUpdate();
    } catch (err: any) {
      setError(err.message || "Failed to save profile");
    }
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwStatus(null);
    try {
      await changeMyPassword(currentPassword, newPassword);
      setCurrentPassword("");
      setNewPassword("");
      setPwStatus({ type: "ok", msg: "Password updated successfully." });
    } catch (err: any) {
      setPwStatus({ type: "err", msg: err.message || "Failed to update password." });
    }
  };

  const handleRevokeSession = async (jti: string) => {
    try {
      await revokeMySession(jti);
      const sess = await fetchMySessions();
      setSessions(sess);
    } catch (err: any) {
      setError(err.message || "Failed to revoke session");
    }
  };

  const handleRevokeOthers = async () => {
    try {
      await revokeOtherSessions();
      const sess = await fetchMySessions();
      setSessions(sess);
    } catch (err: any) {
      setError(err.message || "Failed to sign out other devices");
    }
  };

  const avatars = [
    { id: "1", label: "AD", color: "bg-emerald-950/40 text-emerald-400 border-emerald-800/30" },
    { id: "2", label: "US", color: "bg-indigo-950/40 text-indigo-400 border-indigo-800/30" },
    { id: "3", label: "EN", color: "bg-purple-950/40 text-purple-400 border-purple-800/30" },
    { id: "4", label: "SA", color: "bg-rose-950/40 text-rose-400 border-rose-800/30" },
    { id: "5", label: "TE", color: "bg-sky-950/40 text-sky-400 border-sky-800/30" },
    { id: "6", label: "OP", color: "bg-amber-950/40 text-amber-400 border-amber-800/30" },
  ];

  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center p-8">
        <Loader2 className="w-6 h-6 text-brand-primary animate-spin" />
      </div>
    );
  }

  return (
    <div className="flex-1 p-8 overflow-y-auto max-w-6xl mx-auto w-full space-y-8 animate-fade-in">
      <div>
        <h1 className="text-xl font-bold tracking-wide text-slate-800 dark:text-slate-100 uppercase">
          Account Profile & Active Sessions
        </h1>
        <p className="text-slate-500 text-xs mt-1">
          Manage your employee details, review assigned role permissions, update your password, and monitor signed-in devices.
        </p>
      </div>

      {error && (
        <div className="flex items-center gap-2 p-4 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-xs">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Left: Profile Form */}
        <div className="lg:col-span-2 space-y-6">
          <form onSubmit={handleSave} className="glass-panel rounded-2xl p-6 space-y-5">
            <div className="space-y-3">
              <label className="text-[10px] font-bold text-slate-400 tracking-wider uppercase">
                Choose Profile Avatar
              </label>
              <div className="grid grid-cols-6 gap-3">
                {avatars.map((av) => (
                  <button
                    key={av.id}
                    type="button"
                    onClick={() => setAvatar(av.id)}
                    className={`h-12 border rounded-xl flex items-center justify-center font-bold text-xs relative select-none cursor-pointer transition ${av.color} ${
                      avatar === av.id
                        ? "ring-1 ring-brand-primary border-brand-primary"
                        : "hover:border-slate-800"
                    }`}
                  >
                    {av.label}
                    {avatar === av.id && (
                      <span className="absolute bottom-0 right-0 p-0.5 bg-brand-primary text-slate-950 rounded-tl-lg">
                        <Check className="w-2.5 h-2.5" />
                      </span>
                    )}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-[10px] font-bold text-slate-400 tracking-wider uppercase">
                  Display Name
                </label>
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  required
                  className="w-full bg-brand-dark border border-brand-border focus:border-brand-primary/40 rounded-xl px-4 py-3 text-xs text-slate-800 dark:text-slate-200 focus:outline-none transition"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-[10px] font-bold text-slate-400 tracking-wider uppercase">
                  Corporate Email
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  className="w-full bg-brand-dark border border-brand-border focus:border-brand-primary/40 rounded-xl px-4 py-3 text-xs text-slate-800 dark:text-slate-200 focus:outline-none transition"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <label className="text-[10px] font-bold text-slate-400 tracking-wider uppercase">
                  Employee Code ID
                </label>
                <input
                  type="text"
                  value={empId}
                  onChange={(e) => setEmpId(e.target.value)}
                  required
                  className="w-full bg-brand-dark border border-brand-border focus:border-brand-primary/40 rounded-xl px-4 py-3 text-xs text-slate-800 dark:text-slate-200 focus:outline-none transition"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-[10px] font-bold text-slate-400 tracking-wider uppercase">
                  Job Title
                </label>
                <input
                  type="text"
                  value={jobTitle}
                  onChange={(e) => setJobTitle(e.target.value)}
                  required
                  className="w-full bg-brand-dark border border-brand-border focus:border-brand-primary/40 rounded-xl px-4 py-3 text-xs text-slate-800 dark:text-slate-200 focus:outline-none transition"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-[10px] font-bold text-slate-400 tracking-wider uppercase">
                  Department
                </label>
                <input
                  type="text"
                  value={dept}
                  onChange={(e) => setDept(e.target.value)}
                  required
                  className="w-full bg-brand-dark border border-brand-border focus:border-brand-primary/40 rounded-xl px-4 py-3 text-xs text-slate-800 dark:text-slate-200 focus:outline-none transition"
                />
              </div>
            </div>

            <button
              type="submit"
              className="w-full bg-brand-primary hover:bg-brand-primary/90 text-slate-950 text-xs font-bold uppercase tracking-wider py-3.5 rounded-xl flex items-center justify-center gap-2 transition duration-200 select-none cursor-pointer"
            >
              Save Profile Details
            </button>
          </form>

          {/* Change Password Card */}
          <form onSubmit={handlePasswordChange} className="glass-panel rounded-2xl p-6 space-y-4">
            <h2 className="text-[11px] font-bold text-slate-400 tracking-wider uppercase flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-brand-primary" />
              Update Access Password
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                type="password"
                placeholder="Current Password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                required
                className="bg-brand-dark border border-brand-border rounded-xl px-4 py-2.5 text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:border-brand-primary"
              />
              <input
                type="password"
                placeholder="New Password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
                className="bg-brand-dark border border-brand-border rounded-xl px-4 py-2.5 text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:border-brand-primary"
              />
              <button
                type="submit"
                className="bg-brand-dark border border-brand-border hover:border-brand-primary text-slate-700 dark:text-slate-200 text-xs font-bold uppercase tracking-wider rounded-xl px-4 py-2.5 transition cursor-pointer"
              >
                Change Password
              </button>
            </div>
            {pwStatus && (
              <p className={`text-xs font-semibold ${pwStatus.type === "ok" ? "text-emerald-500" : "text-red-400"}`}>
                {pwStatus.msg}
              </p>
            )}
          </form>
        </div>

        {/* Right: Role, Permissions & Security Summary */}
        <div className="space-y-6">
          <div className="glass-panel rounded-2xl p-6 flex flex-col items-center text-center space-y-3">
            <div className="w-16 h-16 rounded-2xl bg-slate-900 border border-slate-800 flex items-center justify-center text-lg font-bold text-slate-300">
              {avatars.find((av) => av.id === avatar)?.label || "US"}
            </div>
            <div>
              <h4 className="text-sm font-bold text-slate-800 dark:text-slate-100">{displayName}</h4>
              <p className="text-[11px] text-slate-500">{email}</p>
              <p className="text-[10px] text-slate-500 font-semibold tracking-wider uppercase mt-1">
                {jobTitle} • {empId}
              </p>
            </div>
            <div className="flex items-center gap-2 pt-2">
              <span className="px-3 py-1 rounded-lg text-[10px] font-extrabold uppercase bg-brand-primary/10 border border-brand-primary/30 text-brand-primary">
                Role: {profile?.role}
              </span>
              <span className="px-3 py-1 rounded-lg text-[10px] font-extrabold uppercase bg-emerald-500/10 border border-emerald-500/30 text-emerald-500">
                HttpOnly Cookie
              </span>
            </div>
          </div>

          <div className="glass-panel rounded-2xl p-5 space-y-3">
            <h3 className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-2">
              <Shield className="w-3.5 h-3.5 text-brand-primary" />
              Assigned Access Scope
            </h3>
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-500 flex items-center gap-1.5">
                <Cpu className="w-3.5 h-3.5" />
                AI Assistant (LLM)
              </span>
              <span className={`font-bold uppercase text-[10px] ${profile?.llm_access_enabled ? "text-emerald-500" : "text-red-400"}`}>
                {profile?.llm_access_enabled ? "Enabled" : "Blocked"}
              </span>
            </div>
            <div className="space-y-1.5 pt-2 border-t border-brand-border">
              <span className="text-[10px] font-bold text-slate-500 uppercase">Allowed Topics</span>
              <div className="flex flex-wrap gap-1.5">
                {(profile?.allowed_categories || []).map((cat) => (
                  <span
                    key={cat}
                    className="px-2 py-0.5 rounded-md text-[10px] font-bold uppercase bg-indigo-500/10 border border-indigo-500/20 text-indigo-400"
                  >
                    {cat === "*" ? "All Topics (*)" : cat}
                  </span>
                ))}
              </div>
            </div>
          </div>

          {success && (
            <div className="glass-panel rounded-2xl p-4 border-brand-primary/20 animate-fade-in flex items-center gap-2 text-brand-primary text-xs font-bold uppercase tracking-wider">
              <ShieldCheck className="w-4 h-4" />
              Profile saved to server
            </div>
          )}
        </div>
      </div>

      {/* Where You're Signed In (Active Sessions) */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-[11px] font-bold text-slate-400 tracking-wider uppercase flex items-center gap-2">
            <Laptop className="w-4 h-4 text-brand-primary" />
            Where You&apos;re Signed In ({sessions.length} Active)
          </h2>
          {sessions.length > 1 && (
            <button
              onClick={handleRevokeOthers}
              className="text-[10px] font-bold uppercase px-3 py-1.5 rounded-xl border border-red-500/30 bg-red-500/10 text-red-400 hover:bg-red-500/20 transition cursor-pointer"
            >
              Sign out all other devices
            </button>
          )}
        </div>

        <div className="glass-panel rounded-2xl overflow-hidden divide-y divide-brand-border">
          {sessions.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-500">
              No active tracked sessions found.
            </div>
          ) : (
            sessions.map((s) => (
              <div key={s.jti} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-3">
                  <div className="p-2.5 rounded-xl bg-brand-dark border border-brand-border text-brand-primary">
                    <Laptop className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-slate-800 dark:text-slate-100">{s.device_info}</span>
                      {s.is_current && (
                        <span className="px-2 py-0.5 rounded text-[9px] font-extrabold uppercase bg-emerald-500/10 border border-emerald-500/30 text-emerald-500">
                          Current Session
                        </span>
                      )}
                    </div>
                    <p className="text-[10px] text-slate-500 mt-0.5">
                      IP: {s.ip_address} • Signed in: {new Date(s.created_at).toLocaleString()} • Last active: {new Date(s.last_seen_at).toLocaleString()}
                    </p>
                  </div>
                </div>

                {!s.is_current && (
                  <button
                    onClick={() => handleRevokeSession(s.jti)}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[10px] font-bold uppercase border border-red-500/20 bg-red-500/10 text-red-400 hover:bg-red-500/20 transition cursor-pointer self-start sm:self-center"
                  >
                    <LogOut className="w-3 h-3" />
                    Sign Out
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
