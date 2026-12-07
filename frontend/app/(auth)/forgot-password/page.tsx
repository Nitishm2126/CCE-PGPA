"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ThemeToggle } from "@/components/ThemeToggle";
import { FineWorksBrand } from "@/components/shared/FineWorksBrand";
import { FineWorksFooter } from "@/components/shared/FineWorksFooter";
import { getFirebaseAuth, auth as fallbackAuth, isFirebaseConfigured } from "@/lib/firebase";
import { sendPasswordResetEmail } from "firebase/auth";

export default function ForgotPasswordPage() {
  const [identifier, setIdentifier] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isSubmitting) return;

    setErrorMessage(null);
    const trimmed = identifier.trim().toLowerCase();

    if (!trimmed || !trimmed.includes("@")) {
      setErrorMessage("Please enter your College Email.");
      return;
    }

    const targetEmail = trimmed;

    try {
      setIsSubmitting(true);
      const auth = getFirebaseAuth() || fallbackAuth;

      if (!auth || !isFirebaseConfigured()) {
        throw new Error(
          "Authentication service is currently initializing. Please refresh or try again in a moment."
        );
      }

      // Dispatch official Firebase password reset / first-time activation email
      try {
        await sendPasswordResetEmail(auth, targetEmail);
      } catch (fbErr: unknown) {
        const fbCode = (fbErr as { code?: string })?.code;
        if (fbCode === "auth/too-many-requests") {
          setErrorMessage("Too many reset attempts. Please wait a few minutes before trying again.");
          return;
        } else if (fbCode === "auth/invalid-email") {
          setErrorMessage("The provided identifier or email address format is invalid.");
          return;
        }
        // For security & anti-enumeration (auth/user-not-found, etc.), do not leak whether account exists
        console.warn("Password reset dispatch response:", fbCode || fbErr);
      }

      // Always show generic success to prevent account enumeration
      setSubmitted(true);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to send reset link.";
      setErrorMessage(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="w-full min-h-[100dvh] flex-1 flex flex-col justify-between bg-[#F6F8FA] dark:bg-[#0F0F0F] text-slate-900 dark:text-[#F8F8F8] overflow-x-hidden transition-colors">
      {/* 1. Header */}
      <header className="w-full shrink-0 border-b border-slate-200/80 dark:border-[#242424] bg-white/90 dark:bg-[#141414]/90 backdrop-blur-md sticky top-0 z-40 transition-colors">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex min-h-14 sm:min-h-16 py-2 items-center justify-between gap-3 sm:gap-4">
            <FineWorksBrand showDepartment size="md" />
            <div className="flex items-center gap-2 sm:gap-3 shrink-0">
              <ThemeToggle size="sm" />
              <Link
                href="/login"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] rounded-lg text-xs font-semibold border border-slate-300 dark:border-[#2e2e2e] bg-white dark:bg-[#181818] text-slate-700 dark:text-[#F8F8F8] hover:bg-slate-50 dark:hover:bg-[#222222] transition-colors"
              >
                <svg className="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 16l-4-4m0 0l4-4m-4 4h14m-5 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h7a3 3 0 013 3v1" />
                </svg>
                <span>Portal Login</span>
              </Link>
            </div>
          </div>
        </div>
      </header>

      {/* 2. Main Recovery Card Section */}
      <section className="w-full flex-1 flex flex-col justify-center items-center px-4 sm:px-6 py-6 sm:py-10 min-h-0">
        <div className="w-full max-w-[440px] mx-auto mb-3.5 flex items-center justify-between text-xs sm:text-[13px] shrink-0">
          <Link
            href="/login"
            className="inline-flex items-center gap-1.5 font-semibold text-[#1E2A33] dark:text-[#5DD62C] hover:text-[#FFA21A] dark:hover:text-[#4ec224] transition-colors group py-1"
          >
            <span className="transition-transform group-hover:-translate-x-0.5">&larr;</span>
            <span>Back to Portal Login</span>
          </Link>
        </div>

        <div className="w-full max-w-[440px] mx-auto rounded-2xl border border-slate-200/90 dark:border-[#2e2e2e] bg-white dark:bg-[#181818] p-5 sm:p-7 shadow-xs space-y-5 transition-colors">
          <div className="text-center pb-3 border-b border-slate-100 dark:border-[#292929]">
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-[#FFB347]/15 dark:bg-[#5DD62C]/15 text-[#1E2A33] dark:text-[#5DD62C] border border-[#FFB347]/35 dark:border-[#5DD62C]/25">
              <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"
                />
              </svg>
            </div>
            <h1 className="mt-3 pgpa-h1 text-slate-900 dark:text-[#F8F8F8]">
              Password Setup &amp; Reset
            </h1>
            <p className="mt-1 pgpa-label text-slate-500 dark:text-[#A3A3A3]">
              Receive a secure reset link via your official college email
            </p>
          </div>

          {submitted ? (
            /* Success State */
            <div className="space-y-4">
              <div className="rounded-xl border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50 dark:bg-emerald-950/40 p-4 text-xs text-emerald-900 dark:text-emerald-200 space-y-2">
                <div className="flex items-center gap-2">
                  <svg className="h-5 w-5 text-emerald-600 dark:text-emerald-400 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                  <p className="font-semibold text-sm">Setup Link Dispatched</p>
                </div>
                <p className="text-emerald-800 dark:text-emerald-300 leading-relaxed text-[11px]">
                  If an account exists matching that identifier, a secure password setup and reset link has been dispatched directly to the registered college email inbox.
                </p>
                <div className="mt-2 rounded-lg bg-emerald-100/60 dark:bg-emerald-900/40 p-2.5 text-[11px] text-emerald-900 dark:text-emerald-200">
                  <p className="font-medium">Next Steps:</p>
                  <ol className="list-decimal pl-4 mt-1 space-y-1">
                    <li>Open your official College Google Workspace inbox.</li>
                    <li>Look for an email from <strong>CCE-PGPA</strong> with the subject <em>&ldquo;Reset your password&rdquo;</em>.</li>
                    <li>Click the link in the email to set your new password.</li>
                    <li>Return to the portal and log in with your new password.</li>
                  </ol>
                </div>
              </div>

              <div className="pt-2 flex flex-col gap-2">
                <Link
                  href="/login"
                  className="w-full flex items-center justify-center gap-2 rounded-xl bg-[#FFB347] hover:bg-[#FFA21A] active:bg-[#E69528] text-[#1E2A33] border border-[#FFA21A] dark:bg-[#5DD62C] dark:hover:bg-[#4ec224] dark:text-[#0F0F0F] dark:border-transparent font-bold py-2.5 text-xs transition duration-150 shadow-xs"
                >
                  Return to Portal Login
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    setSubmitted(false);
                    setIdentifier("");
                    setErrorMessage(null);
                  }}
                  className="w-full flex items-center justify-center gap-2 rounded-xl border border-slate-300 dark:border-[#292929] hover:bg-slate-50 dark:hover:bg-[#181818] py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-300 transition-colors cursor-pointer"
                >
                  Send to a different ID or email
                </button>
              </div>
            </div>
          ) : (
            /* Request Form */
            <form onSubmit={handleSubmit} className="space-y-4" noValidate>
              {errorMessage && (
                <div
                  role="alert"
                  className="rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/50 p-2.5 text-xs text-rose-800 dark:text-rose-200"
                >
                  <p className="font-semibold text-xs">Error</p>
                  <p className="mt-0.5 text-rose-700 dark:text-rose-300 text-[11px]">{errorMessage}</p>
                </div>
              )}

              <div className="rounded-xl border border-slate-200 dark:border-[#292929] bg-slate-50/70 dark:bg-[#202020] p-3 text-xs text-slate-600 dark:text-[#B0B0B0] leading-relaxed">
                Enter your official college email (<code className="font-mono text-slate-800 dark:text-[#F8F8F8]">@sairamtap.edu.in</code> or <code className="font-mono text-slate-800 dark:text-[#F8F8F8]">@sairam.edu.in</code>) to receive a setup or reset link.
              </div>

              <div>
                <label
                  htmlFor="recovery-identifier-input"
                  className="block text-xs sm:text-[13px] font-semibold text-slate-700 dark:text-[#D8D8D8] mb-1.5"
                >
                  College Email
                </label>
                <input
                  id="recovery-identifier-input"
                  type="email"
                  autoComplete="email"
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="Enter your college email"
                  disabled={isSubmitting}
                  className="block w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-[#2e2e2e] bg-white dark:bg-[#202020] px-3.5 py-2.5 text-sm text-slate-900 dark:text-[#F8F8F8] placeholder-slate-400 dark:placeholder-[#808080] focus:outline-none focus:ring-2 focus:border-[#FFB347] focus:ring-[#FFB347]/30 dark:focus:border-[#5DD62C] dark:focus:ring-[#5DD62C]/20 disabled:opacity-60 transition duration-150"
                />
              </div>

              <div className="pt-1">
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full min-h-[44px] flex items-center justify-center gap-2 rounded-xl bg-[#FFB347] hover:bg-[#FFA21A] active:bg-[#E69528] text-[#1E2A33] border border-[#FFA21A] dark:bg-[#5DD62C] dark:hover:bg-[#4ec224] dark:active:bg-[#44a81f] dark:text-[#0F0F0F] dark:border-transparent font-bold py-2.5 px-4 text-sm transition duration-150 disabled:opacity-60 shadow-xs cursor-pointer"
                >
                  {isSubmitting ? (
                    <>
                      <svg className="animate-spin -ml-1 mr-2 h-4 w-4" fill="none" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                      </svg>
                      <span>Sending Setup Link...</span>
                    </>
                  ) : (
                    <span>Send Password Setup Link &rarr;</span>
                  )}
                </button>
              </div>
            </form>
          )}
        </div>
      </section>

      {/* 3. Footer */}
      <FineWorksFooter />
    </div>
  );
}
