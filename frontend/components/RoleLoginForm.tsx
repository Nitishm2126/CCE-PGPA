"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth-context";
import { UserRole } from "@/types/auth";
import { ROLE_CONFIGS } from "@/lib/role-config";
import { api } from "@/lib/api-client";
import { ThemeToggle } from "@/components/ThemeToggle";
import { FineWorksBrand } from "@/components/shared/FineWorksBrand";
import { FineWorksFooter } from "@/components/shared/FineWorksFooter";
import { AppleLoadingScreen } from "@/components/shared/AppleLoadingScreen";

// Only Student, Mentor, and HOD portals are shown in public switch navigation
const PUBLIC_SWITCH_ROLES: UserRole[] = ["student", "mentor", "hod"];

interface RoleLoginFormProps {
  role: UserRole;
}

const ROLE_THEME_DETAILS = {
  student: {
    ringColor: "focus:border-[#FFB347] focus:ring-[#FFB347]/30 dark:focus:border-[#5DD62C] dark:focus:ring-[#5DD62C]/20",
    buttonBg: "bg-[#FFB347] hover:bg-[#FFA21A] active:bg-[#E69528] text-[#1E2A33] border border-[#FFA21A] dark:bg-[#5DD62C] dark:hover:bg-[#4ec224] dark:active:bg-[#44a81f] dark:text-[#0F0F0F] dark:border-transparent font-bold shadow-xs",
    dotColor: "bg-[#FFB347] dark:bg-[#5DD62C]",
  },
  mentor: {
    ringColor: "focus:border-[#FFB347] focus:ring-[#FFB347]/30 dark:focus:border-[#5DD62C] dark:focus:ring-[#5DD62C]/20",
    buttonBg: "bg-[#FFB347] hover:bg-[#FFA21A] active:bg-[#E69528] text-[#1E2A33] border border-[#FFA21A] dark:bg-[#5DD62C] dark:hover:bg-[#4ec224] dark:active:bg-[#44a81f] dark:text-[#0F0F0F] dark:border-transparent font-bold shadow-xs",
    dotColor: "bg-[#FFB347] dark:bg-[#5DD62C]",
  },
  hod: {
    ringColor: "focus:border-[#FFB347] focus:ring-[#FFB347]/30 dark:focus:border-[#5DD62C] dark:focus:ring-[#5DD62C]/20",
    buttonBg: "bg-[#FFB347] hover:bg-[#FFA21A] active:bg-[#E69528] text-[#1E2A33] border border-[#FFA21A] dark:bg-[#5DD62C] dark:hover:bg-[#4ec224] dark:active:bg-[#44a81f] dark:text-[#0F0F0F] dark:border-transparent font-bold shadow-xs",
    dotColor: "bg-[#FFB347] dark:bg-[#5DD62C]",
  },
  admin: {
    ringColor: "focus:border-[#FFB347] focus:ring-[#FFB347]/30 dark:focus:border-[#5DD62C] dark:focus:ring-[#5DD62C]/20",
    buttonBg: "bg-[#FFB347] hover:bg-[#FFA21A] active:bg-[#E69528] text-[#1E2A33] border border-[#FFA21A] dark:bg-[#5DD62C] dark:hover:bg-[#4ec224] dark:active:bg-[#44a81f] dark:text-[#0F0F0F] dark:border-transparent font-bold shadow-xs",
    dotColor: "bg-[#FFB347] dark:bg-[#5DD62C]",
  },
};

export function RoleLoginForm({ role }: RoleLoginFormProps) {
  const router = useRouter();
  const { user, login, logout, isLoading: authLoading, isLoggingOut, error: authError, clearError } = useAuth();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [justSignedOut, setJustSignedOut] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [roleMismatch, setRoleMismatch] = useState<{
    actualRole: UserRole;
    attemptedRole: UserRole;
  } | null>(null);

  // CRITICAL: If authenticated, automatically redirect to role-specific dashboard
  useEffect(() => {
    if (!authLoading && !isLoggingOut && user) {
      const isAuthorizedForRole =
        user.role === role ||
        (user.role === "hod" && role === "mentor") ||
        (user.accessible_portals && user.accessible_portals.includes(role));

      if (isAuthorizedForRole) {
        router.replace(`/${role}`);
      } else {
        router.replace(ROLE_CONFIGS[user.role]?.dashboardPath || `/${user.role}`);
      }
    }
  }, [user, authLoading, isLoggingOut, role, router]);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      if (params.get("signedOut") === "true") {
        setJustSignedOut(true);
      }
    }
  }, []);

  const handleSwitchAccount = async () => {
    await logout();
    setEmail("");
    setPassword("");
    setLocalError(null);
    setRoleMismatch(null);
    clearError();
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isSubmitting) return;

    clearError();
    setLocalError(null);
    setRoleMismatch(null);

    const trimmed = email.trim();
    if (!trimmed) {
      setLocalError(role === "student" ? "Please enter your college email or register number." : "Please enter your college email address.");
      return;
    }
    if (role !== "student" && !trimmed.includes("@")) {
      setLocalError("Please enter your college email address.");
      return;
    }
    if (!password) {
      setLocalError("Please enter your account password.");
      return;
    }

    try {
      setIsSubmitting(true);
      let targetLoginIdentifier = trimmed;
      if (role === "student" && !trimmed.includes("@")) {
        try {
          const res = await api.resolveStudentIdentifier(trimmed);
          if (res?.email) {
            targetLoginIdentifier = res.email;
          } else {
            targetLoginIdentifier = `${trimmed.toLowerCase()}@sairamtap.edu.in`;
          }
        } catch {
          targetLoginIdentifier = `${trimmed.toLowerCase()}@sairamtap.edu.in`;
        }
      }

      const authenticatedUser = await login(targetLoginIdentifier, password, role);

      if (authenticatedUser) {
        // Verify database role matches requested portal
        const isAuthorizedForRole =
          authenticatedUser.role === role ||
          (authenticatedUser.role === "hod" && role === "mentor") ||
          (authenticatedUser.accessible_portals && authenticatedUser.accessible_portals.includes(role));

        if (!isAuthorizedForRole) {
          await logout();
          setRoleMismatch(null);
          setLocalError("Invalid Credentials");
          return;
        }

        // Check mandatory first-login password change
        if (authenticatedUser.must_change_password) {
          router.replace("/change-password");
          return;
        }

        // Role matches: proceed to authorized dashboard
        router.replace(`/${role}`);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Authentication failed.";
      if (
        msg.includes("Access Denied") ||
        msg.includes("Unauthorized Role") ||
        msg.includes("portal using") ||
        msg.includes("Invalid Credentials")
      ) {
        setLocalError("Invalid Credentials");
      } else {
        setLocalError(msg);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const currentConfig = ROLE_CONFIGS[role];
  const themeDetails = ROLE_THEME_DETAILS[role] || ROLE_THEME_DETAILS.student;
  const displayError = localError || authError;

  if (authLoading || (!isLoggingOut && user)) {
    return (
      <AppleLoadingScreen
        message={`Accessing ${currentConfig?.portalTitle || "portal"}...`}
        submessage={user ? "Redirecting to your authorized dashboard..." : "Verifying credentials..."}
        fullScreen={true}
        variant="login"
      />
    );
  }

  return (
    <div className="w-full min-h-[100dvh] flex flex-col justify-between bg-[#F6F8FA] dark:bg-[#0F0F0F] text-slate-900 dark:text-[#F8F8F8] overflow-x-hidden transition-colors">
      {/* 1. Header with FineWorks Brand & Theme Toggle */}
      <header className="w-full shrink-0 border-b border-slate-200/80 dark:border-[#242424] bg-white/90 dark:bg-[#141414]/90 backdrop-blur-md sticky top-0 z-40 transition-colors">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex min-h-14 sm:min-h-16 py-2 items-center justify-between gap-3">
            <FineWorksBrand role={role} showDepartment size="md" />
            <ThemeToggle size="sm" />
          </div>
        </div>
      </header>

      {/* 2. Main Login Card Container */}
      <main className="w-full max-w-[440px] mx-auto px-4 sm:px-6 flex-1 flex flex-col justify-center py-6 sm:py-10 min-h-0">
        {/* Navigation Breadcrumb / Role Switch Bar */}
        <div className="w-full flex items-center justify-between gap-2 mb-4 text-xs sm:text-[13px] shrink-0">
          <Link
            href="/login"
            className="inline-flex items-center gap-1.5 font-semibold text-[#1E2A33] hover:text-[#FFA21A] dark:text-[#5DD62C] dark:hover:text-[#4ec224] transition-colors py-1.5 min-h-[36px]"
          >
            <span>&larr;</span>
            <span>All Portals</span>
          </Link>

          {/* Quick role switcher links */}
          {role !== "admin" && (
            <div className="flex items-center gap-1 rounded-lg bg-slate-200/60 dark:bg-[#181818] p-0.5 border border-slate-200 dark:border-[#292929] shrink-0">
              {PUBLIC_SWITCH_ROLES.map((r) => {
                const isCurrent = r === role;
                return (
                  <Link
                    key={r}
                    href={ROLE_CONFIGS[r].path}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors min-h-[30px] inline-flex items-center ${
                      isCurrent
                        ? "bg-white dark:bg-[#242424] text-slate-900 dark:text-[#5DD62C] shadow-2xs font-semibold cursor-default"
                        : "text-slate-600 hover:text-slate-900 dark:text-[#A3A3A3] dark:hover:text-[#F8F8F8]"
                    }`}
                  >
                    {ROLE_CONFIGS[r].shortTitle}
                  </Link>
                );
              })}
            </div>
          )}
        </div>

        {/* Signed Out Notification */}
        {justSignedOut && !user && (
          <div
            id="signed-out-success-alert"
            role="status"
            className="w-full mb-4 rounded-xl border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50 dark:bg-emerald-950/50 px-3.5 py-2.5 text-xs sm:text-[13px] text-emerald-900 dark:text-emerald-200 flex items-center justify-between gap-2 shrink-0"
          >
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-emerald-500 shrink-0" />
              <span className="font-medium">Signed out safely.</span>
            </div>
            <button
              type="button"
              onClick={() => setJustSignedOut(false)}
              aria-label="Dismiss notification"
              className="text-emerald-700 dark:text-emerald-300 hover:text-emerald-900 font-bold cursor-pointer p-1 min-h-[32px] min-w-[32px]"
            >
              &times;
            </button>
          </div>
        )}

        {/* Login Card */}
        <div className="w-full rounded-2xl border border-slate-200/90 dark:border-[#2e2e2e] bg-white dark:bg-[#181818] p-5 sm:p-7 shadow-xs">
          {/* Card Header with Proper Hierarchy */}
          <div className="pb-4 mb-5 border-b border-slate-100 dark:border-[#292929]">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#E69528] dark:text-[#5DD62C]">
              CCE-PGPA Management System
            </p>
            <h1 className="pgpa-h1 text-slate-900 dark:text-[#F8F8F8] mt-1">
              {currentConfig.portalTitle}
            </h1>
            <p className="pgpa-label text-slate-500 dark:text-[#A3A3A3] mt-1">
              Sri Sairam Engineering College &bull; Dept. of CCE
            </p>
          </div>

          {/* Authentication Error Alert */}
          {displayError && (
            <div
              role="alert"
              className="mb-4 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 p-3 text-xs sm:text-[13px] text-rose-800 dark:text-rose-200"
            >
              <p className="font-semibold">Invalid Credentials</p>
              {displayError !== "Invalid Credentials" &&
                !displayError.includes("Access Denied") &&
                !displayError.includes("Unauthorized Role") &&
                !displayError.includes("portal using") && (
                  <p className="mt-0.5 text-rose-700 dark:text-rose-300 text-xs leading-snug">{displayError}</p>
                )}
            </div>
          )}

          {/* Active Email/ID + Password Form (Firebase Authentication) */}
          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            {/* Email / Identifier Field */}
            <div>
              <label
                htmlFor="login-email-input"
                className="block text-xs sm:text-[13px] font-semibold text-slate-700 dark:text-[#D8D8D8] mb-1.5"
              >
                {role === "student" ? "College Email or Register Number" : "College Email"}
              </label>
              <input
                id="login-email-input"
                name="email"
                type={role === "student" ? "text" : "email"}
                autoComplete={role === "student" ? "username" : "email"}
                required
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (localError) setLocalError(null);
                }}
                placeholder={
                  role === "student"
                    ? "Enter your SEC ID or college email"
                    : "Enter your college email"
                }
                disabled={isSubmitting}
                className={`block w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-[#2e2e2e] bg-white dark:bg-[#202020] px-3.5 py-2.5 text-sm text-slate-900 dark:text-[#F8F8F8] placeholder-slate-400 dark:placeholder-[#808080] focus:outline-none focus:ring-2 disabled:opacity-60 transition duration-150 ${themeDetails.ringColor}`}
              />
            </div>

            {/* Password Field */}
            <div>
              <div className="flex items-center justify-between mb-1.5 gap-2">
                <label
                  htmlFor="login-password-input"
                  className="block text-xs sm:text-[13px] font-semibold text-slate-700 dark:text-[#D8D8D8]"
                >
                  Password
                </label>
                <Link
                  href="/forgot-password"
                  className="text-xs sm:text-[13px] font-medium text-[#1E2A33] hover:text-[#FFA21A] dark:text-[#5DD62C] dark:hover:text-[#4ec224] transition-colors"
                >
                  Forgot password?
                </Link>
              </div>
              <div className="relative">
                <input
                  id="login-password-input"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your account password"
                  disabled={isSubmitting}
                  className={`block w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-[#2e2e2e] bg-white dark:bg-[#202020] px-3.5 py-2.5 pr-11 text-sm text-slate-900 dark:text-[#F8F8F8] placeholder-slate-400 dark:placeholder-[#808080] focus:outline-none focus:ring-2 disabled:opacity-60 transition duration-150 ${themeDetails.ringColor}`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute inset-y-0 right-0 flex items-center justify-center w-11 text-slate-400 hover:text-slate-600 dark:hover:text-[#F8F8F8] cursor-pointer"
                >
                  {showPassword ? (
                    <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l18 18" />
                    </svg>
                  ) : (
                    <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                    </svg>
                  )}
                </button>
              </div>
            </div>

            {/* Login Button */}
            <div className="pt-2">
              <button
                type="submit"
                id="login-submit-button"
                disabled={isSubmitting}
                className={`w-full min-h-[44px] flex items-center justify-center gap-2 rounded-xl py-2.5 px-4 font-bold text-sm transition-all duration-150 disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer active:scale-[0.99] ${themeDetails.buttonBg}`}
              >
                {isSubmitting ? (
                  <>
                    <svg className="h-4 w-4 animate-spin text-current" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                    </svg>
                    <span>Signing in...</span>
                  </>
                ) : (
                  <span>Sign In as {currentConfig.shortTitle}</span>
                )}
              </button>
            </div>
          </form>
        </div>
      </main>

      {/* 3. FineWorks Minimalist Footer */}
      <FineWorksFooter />
    </div>
  );
}
