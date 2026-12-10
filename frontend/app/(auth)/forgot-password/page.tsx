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
    <div className="w-full min-h-[100dvh] flex-1 flex flex-col justify-between bg-surface-elevated text-text-primary overflow-x-hidden transition-colors">
      {/* 1. Header */}
      <header className="w-full shrink-0 border-b border-border-subtle bg-surface sticky top-0 z-40 transition-colors">
        <div className="mx-auto max-w-5xl px-4 sm:px-6">
          <div className="flex min-h-14 sm:min-h-16 py-2 items-center justify-between gap-3 sm:gap-4">
            <FineWorksBrand showDepartment size="md" />
            <div className="flex items-center gap-2 sm:gap-3 shrink-0">
              <ThemeToggle size="sm" />
              <Link
                href="/login"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-md text-xs font-medium border border-border bg-surface text-text-secondary hover:text-text-primary hover:bg-surface-hover transition-colors"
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
        <div className="w-full max-w-[440px] mx-auto mb-4 flex items-center justify-between text-xs sm:text-[13px] shrink-0">
          <Link
            href="/login"
            className="inline-flex items-center gap-1.5 font-medium text-text-secondary hover:text-accent transition-colors py-1"
          >
            <span>&larr;</span>
            <span>Back to Portal Login</span>
          </Link>
        </div>

        <div className="w-full max-w-[440px] mx-auto rounded-lg border border-border-subtle bg-surface p-5 sm:p-7 space-y-5 transition-colors">
          <div className="pb-4 border-b border-border-subtle">
            <h1 className="pgpa-h1 text-text-primary">
              Password Setup &amp; Reset
            </h1>
            <p className="mt-1 pgpa-label text-text-secondary">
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
                <p className="text-emerald-800 dark:text-emerald-300 leading-relaxed text-xs">
                  If an account matches this email, a reset link has been sent to your inbox.
                </p>
                <div className="mt-2 rounded-lg bg-emerald-100/60 dark:bg-emerald-900/40 p-2.5 text-xs text-emerald-900 dark:text-emerald-200">
                  <p className="font-medium">Next Steps</p>
                  <ol className="list-decimal pl-4 mt-1 space-y-1">
                    <li>Open your College Workspace inbox.</li>
                    <li>Find the email from <strong>CCE-PGPA</strong> (&ldquo;Reset your password&rdquo;).</li>
                    <li>Follow the link to set your new password, then sign in.</li>
                  </ol>
                </div>
              </div>

              <div className="pt-2 flex flex-col gap-2">
                <Link
                  href="/login"
                  className="w-full min-h-[42px] flex items-center justify-center gap-2 rounded-md bg-accent hover:bg-accent-hover active:bg-accent-active text-accent-foreground font-medium py-2.5 px-4 text-sm transition-colors"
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
                  className="w-full min-h-[42px] flex items-center justify-center gap-2 rounded-md border border-border hover:bg-surface-hover py-2.5 text-xs font-medium text-text-secondary transition-colors cursor-pointer"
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

              <p className="text-xs text-text-secondary leading-relaxed border-l-2 border-border pl-3">
                Enter your college email (<code className="font-mono text-text-primary">@sairamtap.edu.in</code> or <code className="font-mono text-text-primary">@sairam.edu.in</code>).
              </p>

              <div>
                <label
                  htmlFor="recovery-identifier-input"
                  className="block text-xs sm:text-[13px] font-medium text-text-secondary mb-1.5"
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
                  className="block w-full min-h-[42px] rounded-md border border-border bg-surface px-3.5 py-2 text-sm text-text-primary placeholder-text-muted focus:outline-none focus:ring-2 focus:border-accent focus:ring-accent/25 disabled:opacity-60 transition duration-150"
                />
              </div>

              <div className="pt-1">
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full min-h-[42px] flex items-center justify-center gap-2 rounded-md bg-accent hover:bg-accent-hover active:bg-accent-active text-accent-foreground border border-transparent font-medium py-2.5 px-4 text-sm transition-colors disabled:opacity-60 cursor-pointer"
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
