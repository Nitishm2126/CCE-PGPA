"use client";

import React, { Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  ChevronDown,
  GraduationCap,
  ShieldCheck,
  UserCheck,
  X,
} from "lucide-react";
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
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] dark:bg-[#0A0A0A] text-[#0F172A] dark:text-[#F8FAFC] transition-colors duration-200 selection:bg-[#337418]/15 dark:selection:bg-[#5DD62C]/20">
      {/* Top Navigation Header */}
      <header className="w-full border-b border-[#E2E8F0] dark:border-[#1F1F1F] bg-white/95 dark:bg-[#0F0F0F]/95 backdrop-blur-sm">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <FineWorksBrand showDepartment size="md" />
          <ThemeToggle size="sm" />
        </div>
      </header>

      {/* Main Portal Landing Content */}
      <main className="flex-1 w-full max-w-4xl mx-auto px-4 sm:px-6 py-8 sm:py-12 flex flex-col justify-center">
        {/* Signed-out Confirmation Notice */}
        {justSignedOut && (
          <div
            role="status"
            className="mb-6 rounded-xl border border-[#337418]/25 dark:border-[#5DD62C]/30 bg-[#337418]/[0.06] dark:bg-[#5DD62C]/[0.08] px-4 py-3 flex items-center justify-between gap-3"
          >
            <div className="flex items-center gap-2.5 text-sm font-medium text-[#225010] dark:text-[#7CE84E]">
              <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>You have been signed out safely.</span>
            </div>
            <button
              type="button"
              onClick={() => setDismissed(true)}
              aria-label="Dismiss sign-out notice"
              className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg text-[#475569] dark:text-[#9CA3AF] hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Institutional Portal Title Block */}
        <section className="text-center max-w-2xl mx-auto">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-[#E2E8F0] dark:border-[#262626] bg-white dark:bg-[#141414] text-xs font-medium text-[#475569] dark:text-[#A1A1AA]">
            <span
              className="w-1.5 h-1.5 rounded-full bg-[#337418] dark:bg-[#5DD62C]"
              aria-hidden="true"
            />
            <span>Sri Sairam Engineering College · Dept. of CCE</span>
          </div>

          <h1 className="mt-4 text-2xl sm:text-3xl font-semibold tracking-tight text-[#0F172A] dark:text-white">
            CCE PGPA Portal
          </h1>

          <p className="mt-2.5 text-sm sm:text-base text-[#475569] dark:text-[#A1A1AA] leading-relaxed">
            Program Grade Point Average portal for academic submissions, mentoring, and department review.
          </p>
        </section>

        {/* Primary Two-Option Login Hierarchy */}
        <section
          aria-label="Portal login options"
          className="mt-8 sm:mt-10 grid grid-cols-1 md:grid-cols-2 gap-5 items-start"
        >
          {/* 1. Student Login Card */}
          <Link
            id="portal-card-student"
            href={studentHref}
            className="group flex flex-col justify-between rounded-2xl border border-[#E2E8F0] dark:border-[#242424] bg-white dark:bg-[#141414] p-6 sm:p-7 shadow-xs hover:border-[#337418]/70 dark:hover:border-[#5DD62C]/60 hover:shadow-md transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#337418] dark:focus-visible:ring-[#5DD62C]"
          >
            <div>
              <div className="flex items-center justify-between gap-3">
                <div className="w-11 h-11 rounded-xl bg-[#337418]/10 dark:bg-[#5DD62C]/12 text-[#337418] dark:text-[#5DD62C] flex items-center justify-center">
                  <GraduationCap className="w-5 h-5" aria-hidden="true" />
                </div>
                <span className="text-xs font-medium px-2.5 py-1 rounded-md bg-[#F1F5F9] dark:bg-[#1F1F1F] text-[#475569] dark:text-[#A1A1AA]">
                  Student
                </span>
              </div>

              <h2 className="mt-5 text-lg font-semibold text-[#0F172A] dark:text-white">
                Student Login
              </h2>

              <p className="mt-1.5 text-sm text-[#475569] dark:text-[#A1A1AA] leading-relaxed">
                Submit PGPA achievements, upload verification evidence, and track semester progress.
              </p>
            </div>

            <div className="mt-6 min-h-[44px] w-full rounded-xl bg-[#337418] group-hover:bg-[#285E12] dark:bg-[#5DD62C] dark:group-hover:bg-[#4DC420] text-white dark:text-[#0A0A0A] px-4 py-2.5 text-sm font-semibold flex items-center justify-between transition-colors">
              <span>Continue as Student</span>
              <ArrowRight
                className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            </div>
          </Link>

          {/* 2. Faculty Login Card (Reveals Mentor Login & HOD Login) */}
          <div
            id="portal-card-faculty"
            className={`rounded-2xl border bg-white dark:bg-[#141414] p-6 sm:p-7 transition-all duration-200 ${
              facultyOpen
                ? "border-[#337418] dark:border-[#5DD62C] shadow-md"
                : "border-[#E2E8F0] dark:border-[#242424] shadow-xs hover:border-[#0F172A]/35 dark:hover:border-white/25 hover:shadow-md"
            }`}
          >
            <button
              type="button"
              onClick={() => setFacultyOpen((prev) => !prev)}
              aria-expanded={facultyOpen}
              aria-controls="faculty-role-options"
              className="w-full text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#337418] dark:focus-visible:ring-[#5DD62C] rounded-xl"
            >
              <div className="flex items-center justify-between gap-3">
                <div className="w-11 h-11 rounded-xl bg-[#0F172A]/[0.06] dark:bg-white/[0.08] text-[#0F172A] dark:text-white flex items-center justify-center">
                  <ShieldCheck className="w-5 h-5" aria-hidden="true" />
                </div>
                <span className="text-xs font-medium px-2.5 py-1 rounded-md bg-[#F1F5F9] dark:bg-[#1F1F1F] text-[#475569] dark:text-[#A1A1AA]">
                  Faculty
                </span>
              </div>

              <h2 className="mt-5 text-lg font-semibold text-[#0F172A] dark:text-white">
                Faculty Login
              </h2>

              <p className="mt-1.5 text-sm text-[#475569] dark:text-[#A1A1AA] leading-relaxed">
                Access faculty evaluation workflows as a Department Mentor or Head of Department.
              </p>

              <div
                className={`mt-6 min-h-[44px] w-full rounded-xl px-4 py-2.5 text-sm font-semibold flex items-center justify-between transition-colors ${
                  facultyOpen
                    ? "bg-[#F1F5F9] dark:bg-[#202020] text-[#0F172A] dark:text-white border border-[#CBD5E1] dark:border-[#303030]"
                    : "bg-[#0F172A] hover:bg-[#1E293B] text-white dark:bg-[#F8FAFC] dark:hover:bg-[#E2E8F0] dark:text-[#0A0A0A]"
                }`}
              >
                <span>{facultyOpen ? "Select Faculty Role" : "Faculty Login"}</span>
                <ChevronDown
                  className={`w-4 h-4 transition-transform duration-200 ${
                    facultyOpen ? "rotate-180" : ""
                  }`}
                  aria-hidden="true"
                />
              </div>
            </button>

            {/* Revealed Mentor & HOD Login Options */}
            {facultyOpen && (
              <div
                id="faculty-role-options"
                className="mt-4 pt-4 border-t border-[#E2E8F0] dark:border-[#242424] space-y-2.5"
              >
                <Link
                  id="portal-card-mentor"
                  href={mentorHref}
                  className="group/role min-h-[56px] w-full rounded-xl border border-[#E2E8F0] dark:border-[#2A2A2A] bg-[#F8FAFC] dark:bg-[#191919] hover:border-[#337418] dark:hover:border-[#5DD62C] hover:bg-[#337418]/[0.04] dark:hover:bg-[#5DD62C]/[0.06] px-4 py-3 flex items-center justify-between gap-3 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#337418] dark:focus-visible:ring-[#5DD62C]"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-lg bg-[#337418]/10 dark:bg-[#5DD62C]/12 text-[#337418] dark:text-[#5DD62C] flex items-center justify-center shrink-0">
                      <UserCheck className="w-4 h-4" aria-hidden="true" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-[#0F172A] dark:text-white">
                        Mentor Login
                      </div>
                      <div className="text-xs text-[#64748B] dark:text-[#9CA3AF] truncate">
                        Review submissions &amp; mentor cohorts
                      </div>
                    </div>
                  </div>
                  <ArrowRight
                    className="w-4 h-4 shrink-0 text-[#64748B] dark:text-[#9CA3AF] group-hover/role:text-[#337418] dark:group-hover/role:text-[#5DD62C] group-hover/role:translate-x-0.5 transition-all"
                    aria-hidden="true"
                  />
                </Link>

                <Link
                  id="portal-card-hod"
                  href={hodHref}
                  className="group/role min-h-[56px] w-full rounded-xl border border-[#E2E8F0] dark:border-[#2A2A2A] bg-[#F8FAFC] dark:bg-[#191919] hover:border-[#337418] dark:hover:border-[#5DD62C] hover:bg-[#337418]/[0.04] dark:hover:bg-[#5DD62C]/[0.06] px-4 py-3 flex items-center justify-between gap-3 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#337418] dark:focus-visible:ring-[#5DD62C]"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-lg bg-[#337418]/10 dark:bg-[#5DD62C]/12 text-[#337418] dark:text-[#5DD62C] flex items-center justify-center shrink-0">
                      <Building2 className="w-4 h-4" aria-hidden="true" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-[#0F172A] dark:text-white">
                        HOD Login
                      </div>
                      <div className="text-xs text-[#64748B] dark:text-[#9CA3AF] truncate">
                        Department oversight &amp; analytics
                      </div>
                    </div>
                  </div>
                  <ArrowRight
                    className="w-4 h-4 shrink-0 text-[#64748B] dark:text-[#9CA3AF] group-hover/role:text-[#337418] dark:group-hover/role:text-[#5DD62C] group-hover/role:translate-x-0.5 transition-all"
                    aria-hidden="true"
                  />
                </Link>
              </div>
            )}
          </div>
        </section>
      </main>

      {/* Discreet Admin Login Entry Preserved in Footer */}
      <FineWorksFooter enableAdminLoginEntry={true} />
    </div>
  );
}

function PortalSelectionFallback() {
  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] dark:bg-[#0A0A0A]">
      <div className="w-full h-16 border-b border-[#E2E8F0] dark:border-[#1F1F1F] bg-white dark:bg-[#0F0F0F]" />
      <div className="flex-1 w-full max-w-4xl mx-auto px-4 sm:px-6 py-12 flex flex-col justify-center">
        <div className="h-24 max-w-md mx-auto w-full rounded-xl bg-black/5 dark:bg-white/5 animate-pulse" />
        <div className="mt-10 grid grid-cols-1 md:grid-cols-2 gap-5">
          {[1, 2].map((i) => (
            <div
              key={i}
              className="h-56 rounded-2xl border border-[#E2E8F0] dark:border-[#242424] bg-white dark:bg-[#141414] animate-pulse"
            />
          ))}
        </div>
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
