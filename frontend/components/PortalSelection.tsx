"use client";

import React, { Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { CheckCircle2, ChevronDown, X } from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { ROLE_CONFIGS } from "@/lib/role-config";
import { ThemeToggle } from "@/components/ThemeToggle";
import { FineWorksBrand } from "@/components/shared/FineWorksBrand";
import { FineWorksFooter } from "@/components/shared/FineWorksFooter";
import { AppleLoadingScreen } from "@/components/shared/AppleLoadingScreen";

function PortalSelectionContent() {
  const router = useRouter();
  const { user, isLoading, isLoggingOut } = useAuth();
  const searchParams = useSearchParams();
  const [dismissed, setDismissed] = React.useState(false);
  const [facultyOpen, setFacultyOpen] = React.useState(false);
  const justSignedOut = searchParams?.get("signedOut") === "true" && !dismissed;

  // CRITICAL: If authenticated, automatically redirect to role-specific dashboard
  React.useEffect(() => {
    if (!isLoading && !isLoggingOut && user) {
      const targetPath = ROLE_CONFIGS[user.role]?.dashboardPath || `/${user.role}`;
      router.replace(targetPath);
    }
  }, [user, isLoading, isLoggingOut, router]);

  // Allow keyboard Escape to collapse the Faculty role selector
  React.useEffect(() => {
    if (!facultyOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setFacultyOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [facultyOpen]);

  // While resolving session or redirecting authenticated user, show clean loading state
  if (isLoading || (!isLoggingOut && user)) {
    return (
      <AppleLoadingScreen
        message="Accessing institutional portal..."
        submessage={
          user
            ? `Redirecting to ${ROLE_CONFIGS[user.role]?.shortTitle || "user"} dashboard...`
            : "Verifying session..."
        }
        fullScreen={true}
      />
    );
  }

  const studentHref = user && user.role === "student" ? "/student" : "/login/student";
  const mentorHref =
    user && (user.role === "mentor" || user.role === "hod") ? "/mentor" : "/login/mentor";
  const hodHref = user && user.role === "hod" ? "/hod" : "/login/hod";

  return (
    <div className="min-h-screen flex flex-col bg-surface-elevated text-text-primary transition-colors duration-150">
      {/* Top Navigation Header */}
      <header className="w-full border-b border-border-subtle bg-surface">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <FineWorksBrand showDepartment size="md" />
          <ThemeToggle size="sm" />
        </div>
      </header>

      {/* Main Portal Landing Content */}
      <main className="flex-1 w-full max-w-3xl mx-auto px-4 sm:px-6 py-10 sm:py-16 flex flex-col justify-center">
        {/* Signed-out Confirmation Notice */}
        {justSignedOut && (
          <div
            role="status"
            className="mb-6 rounded-md border border-border bg-surface px-4 py-2.5 flex items-center justify-between gap-3"
          >
            <div className="flex items-center gap-2 text-sm text-text-primary">
              <CheckCircle2 className="w-4 h-4 text-accent shrink-0" aria-hidden="true" />
              <span>You have been signed out safely.</span>
            </div>
            <button
              type="button"
              onClick={() => setDismissed(true)}
              aria-label="Dismiss sign-out notice"
              className="min-h-[32px] min-w-[32px] inline-flex items-center justify-center rounded text-text-muted hover:text-text-primary hover:bg-surface-hover transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Institutional Title Block */}
        <section className="mb-8">
          <h1 className="pgpa-h1 text-text-primary">CCE PGPA Portal</h1>
          <p className="mt-1.5 text-sm text-text-secondary">
            Select your institutional role to access PGPA submissions, reviews, and records.
          </p>
        </section>

        {/* Primary Two-Option Login Hierarchy */}
        <section aria-label="Portal login options" className="space-y-4">
          {/* 1. Student Login Panel */}
          <div
            id="portal-card-student"
            className="rounded-lg border border-border-subtle bg-surface p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
          >
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-text-primary">Student Login</h2>
              <p className="mt-1 text-sm text-text-secondary">
                Submit PGPA achievements and track your progress.
              </p>
            </div>
            <Link
              href={studentHref}
              className="inline-flex items-center justify-center shrink-0 min-h-[40px] px-5 py-2 rounded-md bg-accent hover:bg-accent-hover active:bg-accent-active text-accent-foreground text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2"
            >
              Student Login
            </Link>
          </div>

          {/* 2. Faculty Login Panel (Expands Mentor Login & HOD Login) */}
          <div
            id="portal-card-faculty"
            className="rounded-lg border border-border-subtle bg-surface p-5 sm:p-6"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="min-w-0">
                <h2 className="text-base font-semibold text-text-primary">Faculty Login</h2>
                <p className="mt-1 text-sm text-text-secondary">
                  For Department Mentors and Head of Department.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setFacultyOpen((prev) => !prev)}
                aria-expanded={facultyOpen}
                aria-controls="faculty-role-options"
                className="inline-flex items-center justify-center gap-2 shrink-0 min-h-[40px] px-5 py-2 rounded-md bg-accent hover:bg-accent-hover active:bg-accent-active text-accent-foreground text-sm font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2"
              >
                <span>Faculty Login</span>
                <ChevronDown
                  className={`w-4 h-4 transition-transform duration-150 ${
                    facultyOpen ? "rotate-180" : ""
                  }`}
                  aria-hidden="true"
                />
              </button>
            </div>

            {facultyOpen && (
              <div
                id="faculty-role-options"
                className="mt-4 pt-4 border-t border-border-subtle grid grid-cols-1 sm:grid-cols-2 gap-3"
              >
                <Link
                  id="portal-card-mentor"
                  href={mentorHref}
                  className="rounded-md border border-border-subtle bg-surface-elevated hover:border-accent hover:bg-surface-hover px-4 py-3 flex flex-col justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                >
                  <span className="text-sm font-semibold text-text-primary">Mentor Login</span>
                  <span className="mt-0.5 text-xs text-text-secondary">
                    Review submissions and mentor cohorts.
                  </span>
                </Link>

                <Link
                  id="portal-card-hod"
                  href={hodHref}
                  className="rounded-md border border-border-subtle bg-surface-elevated hover:border-accent hover:bg-surface-hover px-4 py-3 flex flex-col justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                >
                  <span className="text-sm font-semibold text-text-primary">HOD Login</span>
                  <span className="mt-0.5 text-xs text-text-secondary">
                    Department oversight and analytics.
                  </span>
                </Link>
              </div>
            )}
          </div>
        </section>
      </main>

      {/* Institutional Footer */}
      <FineWorksFooter enableAdminLoginEntry={true} />
    </div>
  );
}

function PortalSelectionFallback() {
  return (
    <div className="min-h-screen flex flex-col bg-surface-elevated">
      <div className="w-full h-16 border-b border-border-subtle bg-surface" />
      <div className="flex-1 w-full max-w-3xl mx-auto px-4 sm:px-6 py-12 flex flex-col justify-center space-y-4">
        <div className="h-14 w-64 rounded bg-surface border border-border-subtle animate-pulse" />
        <div className="h-24 rounded-lg bg-surface border border-border-subtle animate-pulse" />
        <div className="h-24 rounded-lg bg-surface border border-border-subtle animate-pulse" />
      </div>
    </div>
  );
}

export function PortalSelection() {
  return (
    <Suspense fallback={<PortalSelectionFallback />}>
      <PortalSelectionContent />
    </Suspense>
  );
}
