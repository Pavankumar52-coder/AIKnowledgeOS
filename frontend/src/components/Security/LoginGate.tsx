import { useState } from "react";
import type { FormEvent } from "react";
import { Eye, EyeOff, Loader2, ArrowLeft, AlertCircle } from "lucide-react";
import { loginUser } from "../../services/api";

interface LoginGateProps {
  onLoginSuccess: (username: string) => void;
  onNavigateBack: () => void;
}

export default function LoginGate({ onLoginSuccess, onNavigateBack }: LoginGateProps) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<{ username?: string; password?: string; submit?: string }>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  const validateForm = () => {
    const newErrors: { username?: string; password?: string } = {};
    
    if (!username.trim()) {
      newErrors.username = "Username is required.";
    }

    if (!password) {
      newErrors.password = "Password access code is required.";
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleLoginSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!validateForm()) return;

    setIsSubmitting(true);
    setErrors({});

    try {
      const data = await loginUser(username.trim(), password);
      
      // Store session metadata profiles locally
      localStorage.setItem("user_authenticated", "true");
      localStorage.setItem("user_profile_name", data.username);
      localStorage.setItem("user_profile_role", data.role === "Admin" ? "System Administrator" : data.role);
      localStorage.setItem("user_profile_avatar", data.avatar);
      
      // Default placeholder fields
      localStorage.setItem("user_profile_dept", data.role === "Admin" ? "Executive Operations" : "Staff Directory");
      localStorage.setItem("user_profile_id", data.role === "Admin" ? "DIR-7700" : "DIR-0424");
      
      onLoginSuccess(data.username);
    } catch (err: any) {
      setErrors({ submit: err.message || "Failed to sign in. Verify your access credentials." });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="h-screen w-screen flex items-center justify-center p-6 bg-slate-50 font-sans select-none overflow-hidden transition-colors duration-300">
      
      {/* Outer Card */}
      <div className="w-full max-w-sm bg-white border border-slate-200 rounded-3xl p-8 shadow-xl relative animate-fade-in">
        
        {/* Back navigation button */}
        <button
          onClick={onNavigateBack}
          className="absolute left-6 top-6 text-slate-400 hover:text-slate-700 flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider transition cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Back
        </button>

        {/* Brand Icon */}
        <div className="flex flex-col items-center text-center mt-6 mb-6">
          <div className="w-14 h-14 mb-4 relative flex items-center justify-center">
            <img src="/knowledge_os_icon.svg" alt="AI Knowledge OS" className="w-14 h-14 object-contain" />
          </div>

          <h2 className="text-slate-800 font-extrabold text-lg uppercase tracking-wide">
            Secure Sign In
          </h2>
          <p className="text-slate-500 text-xs mt-1 leading-relaxed">
            Enter credentials to access your document workspace.
          </p>
        </div>

        {/* Submit Error banner */}
        {errors.submit && (
          <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-xl text-red-500 text-[10px] font-bold uppercase tracking-wider flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errors.submit}</span>
          </div>
        )}

        {/* Input Form */}
        <form onSubmit={handleLoginSubmit} className="space-y-4">
          
          {/* Username */}
          <div className="space-y-1">
            <label className="text-[10px] font-bold text-slate-500 tracking-wider uppercase">
              Username
            </label>
            <input
              type="text"
              value={username}
              onChange={(e) => {
                setUsername(e.target.value);
                if (errors.username) setErrors((prev) => ({ ...prev, username: undefined }));
              }}
              placeholder="e.g. Pavankumar T"
              disabled={isSubmitting}
              className={`w-full bg-slate-50 border rounded-xl px-4 py-3 text-xs text-slate-800 focus:outline-none focus:ring-1 transition ${
                errors.username
                  ? "border-red-500/50 focus:border-red-500"
                  : "border-slate-200 focus:border-brand-primary/45 focus:ring-brand-primary/20"
              }`}
            />
            {errors.username && (
              <span className="text-[9px] font-bold text-red-500 block mt-0.5">
                {errors.username}
              </span>
            )}
          </div>

          {/* Password */}
          <div className="space-y-1">
            <label className="text-[10px] font-bold text-slate-500 tracking-wider uppercase">
              Access Code
            </label>
            <div className="relative">
              <input
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (errors.password) setErrors((prev) => ({ ...prev, password: undefined }));
                }}
                placeholder="Enter access code"
                disabled={isSubmitting}
                className={`w-full bg-slate-50 border rounded-xl pl-4 pr-10 py-3 text-xs text-slate-800 focus:outline-none focus:ring-1 transition ${
                  errors.password
                    ? "border-red-500/50 focus:border-red-500"
                    : "border-slate-200 focus:border-brand-primary/45 focus:ring-brand-primary/20"
                }`}
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3.5 top-3.5 text-slate-400 hover:text-slate-650 transition"
              >
                {showPassword ? <EyeOff className="w-4.5 h-4.5" /> : <Eye className="w-4.5 h-4.5" />}
              </button>
            </div>
            {errors.password && (
              <span className="text-[9px] font-bold text-red-500 block mt-0.5">
                {errors.password}
              </span>
            )}
          </div>

          {/* Action button */}
          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full bg-brand-primary hover:opacity-90 disabled:bg-slate-900 disabled:text-slate-600 text-slate-950 text-xs font-bold uppercase tracking-wider py-3.5 rounded-xl flex items-center justify-center gap-2 hover:scale-[1.01] active:scale-100 transition-all select-none cursor-pointer"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Signing In...
              </>
            ) : (
              "Sign In"
            )}
          </button>
        </form>

        {/* Footer attribution */}
        <div className="mt-6 pt-4 border-t border-slate-100 text-center select-none">
          <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">
            Created by Pavankumar T
          </span>
        </div>

      </div>
    </div>
  );
}
