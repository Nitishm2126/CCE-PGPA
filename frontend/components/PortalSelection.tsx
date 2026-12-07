"use client";

import React, { Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/lib/auth-context";
import { UserRole } from "@/types/auth";
import { ROLE_CONFIGS } from "@/lib/role-config";
import { ThemeToggle } from "@/components/ThemeToggle";
import { FineWorksBrand } from "@/components/shared/FineWorksBrand";
import { FineWorksFooter } from "@/components/shared/FineWorksFooter";
import { AppleLoadingScreen } from "@/components/shared/AppleLoadingScreen";

// Theme palettes for the 3 primary institutional cards
interface PortalCardTheme {
  cardBorder: string;
  hoverBorder: string;
  focusRing: string;
  badgeBg: string;
  badgeText: string;
  iconBg: string;
  iconText: string;
  buttonBg: string;
  buttonHoverBg: string;
}

const PORTAL_CARD_THEMES: Record<string, PortalCardTheme> = {
  student: {
    cardBorder: "border-slate-200/90 dark:border-slate-800",
    hoverBorder: "hover:border-[#FFB347] dark:hover:border-[#5DD62C]/70",
    focusRing: "focus-visible:ring-[#FFB347] dark:focus-visible:ring-[#5DD62C]",
    badgeBg: "bg-[#FFB347]/15 dark:bg-[#337418]/25 border-[#FFB347]/40 dark:border-[#5DD62C]/30",
    badgeText: "text-[#1E2A33] dark:text-[#5DD62C] font-bold",
    iconBg: "bg-[#FFB347]/15 dark:bg-[#337418]/25",
    iconText: "text-[#1E2A33] dark:text-[#5DD62C]",
    buttonBg: "bg-[#FFB347] hover:bg-[#FFA21A] active:bg-[#E69528] text-[#1E2A33] border border-[#FFA21A] dark:bg-[#5DD62C] dark:hover:bg-[#4ec224] dark:text-[#0F0F0F] dark:border-transparent font-bold",
    buttonHoverBg: "hover:bg-[#FFA21A] dark:hover:bg-[#4ec224]",
  },
  mentor: {
    cardBorder: "border-slate-200/90 dark:border-slate-800",
    hoverBorder: "hover:border-[#FFB347] dark:hover:border-[#5DD62C]/70",
    focusRing: "focus-visible:ring-[#FFB347] dark:focus-visible:ring-[#5DD62C]",
    badgeBg: "bg-[#FFB347]/15 dark:bg-[#337418]/25 border-[#FFB347]/40 dark:border-[#5DD62C]/30",
    badgeText: "text-[#1E2A33] dark:text-[#5DD62C] font-bold",
    iconBg: "bg-[#FFB347]/15 dark:bg-[#337418]/25",
    iconText: "text-[#1E2A33] dark:text-[#5DD62C]",
    buttonBg: "bg-[#FFB347] hover:bg-[#FFA21A] active:bg-[#E69528] text-[#1E2A33] border border-[#FFA21A] dark:bg-[#5DD62C] dark:hover:bg-[#4ec224] dark:text-[#0F0F0F] dark:border-transparent font-bold",
    buttonHoverBg: "hover:bg-[#FFA21A] dark:hover:bg-[#4ec224]",
  },
  hod: {
    cardBorder: "border-slate-200/90 dark:border-slate-800",
    hoverBorder: "hover:border-[#FFB347] dark:hover:border-[#5DD62C]/70",
    focusRing: "focus-visible:ring-[#FFB347] dark:focus-visible:ring-[#5DD62C]",
    badgeBg: "bg-[#FFB347]/15 dark:bg-[#337418]/25 border-[#FFB347]/40 dark:border-[#5DD62C]/30",
    badgeText: "text-[#1E2A33] dark:text-[#5DD62C] font-bold",
    iconBg: "bg-[#FFB347]/15 dark:bg-[#337418]/25",
    iconText: "text-[#1E2A33] dark:text-[#5DD62C]",
    buttonBg: "bg-[#FFB347] hover:bg-[#FFA21A] active:bg-[#E69528] text-[#1E2A33] border border-[#FFA21A] dark:bg-[#5DD62C] dark:hover:bg-[#4ec224] dark:text-[#0F0F0F] dark:border-transparent font-bold",
    buttonHoverBg: "hover:bg-[#FFA21A] dark:hover:bg-[#4ec224]",
  },
};

const PORTAL_CARD_METADATA: Record<string, { description: string }> = {
  student: {
    description: "Submit achievements, upload certificates, track semester progress and review evaluation remarks.",
  },
  mentor: {
    description: "Audit assigned student records, verify activity evidence, award verified points and mentor cohorts.",
  },
  hod: {
    description: "Department oversight, mentorship governance, performance matrix analytics and official reporting.",
  },
};

const ROTATING_WORDS = [
  "Management System",
  "Academic Excellence",
  "Point Matrix & Audit",
  "Student Portfolios",
  "Performance Tracking",
];

function PortalSelectionContent() {
  const router = useRouter();
  const { user, isLoading, isLoggingOut } = useAuth();
  const searchParams = useSearchParams();
  const [dismissed, setDismissed] = React.useState(false);
  const [wordIndex, setWordIndex] = React.useState(0);
  const justSignedOut = searchParams?.get("signedOut") === "true" && !dismissed;

  // Smooth rotating word animation timer for landing heading
  React.useEffect(() => {
    if (typeof window === "undefined") return;
    const mediaQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (mediaQuery.matches) return;

    const timer = setInterval(() => {
      setWordIndex((prev) => (prev + 1) % ROTATING_WORDS.length);
    }, 2800);

    return () => clearInterval(timer);
  }, []);

  // CRITICAL: If authenticated, automatically redirect to role-specific dashboard
  React.useEffect(() => {
    if (!isLoading && !isLoggingOut && user) {
      const targetPath = ROLE_CONFIGS[user.role]?.dashboardPath || `/${user.role}`;
      router.replace(targetPath);
    }
  }, [user, isLoading, isLoggingOut, router]);

  // While resolving session or while redirecting authenticated user, display clean screen
  if (isLoading || (!isLoggingOut && user)) {
    return (
      <AppleLoadingScreen
        message="Accessing institutional portal..."
        submessage={user ? `Redirecting to ${ROLE_CONFIGS[user.role]?.shortTitle || "user"} dashboard...` : "Verifying session..."}
        fullScreen={true}
      />
    );
  }

  // Display the 3 public institutional portals (Student, Mentor, HOD)
  // Admin is accessed discreetly via the footer
  const publicPortals: UserRole[] = ["student", "mentor", "hod"];

  return (
    <div className="w-full min-h-[100dvh] flex flex-col justify-between bg-[#F6F8FA] dark:bg-[#0F0F0F] text-slate-900 dark:text-[#F8F8F8] overflow-x-hidden transition-colors">
      {/* 1. Header */}
      <header className="w-full shrink-0 border-b border-slate-200/80 dark:border-[#242424] bg-white/90 dark:bg-[#141414]/90 backdrop-blur-md sticky top-0 z-40 transition-colors">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex min-h-14 sm:min-h-16 py-2 items-center justify-between gap-3">
            {/* Left: Branding & Department Identity */}
            <FineWorksBrand showDepartment size="md" />

            {/* Right: Theme Toggle */}
            <div className="flex items-center gap-3 shrink-0">
              <ThemeToggle size="sm" />
            </div>
          </div>
        </div>
      </header>

      {/* 2. Main Portal Selection Section */}
      <main className="w-full flex-1 flex flex-col justify-center items-center px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto py-6 sm:py-10 min-h-0">
        {/* Department Title & Institutional Intro */}
        <section className="text-center w-full max-w-3xl mx-auto space-y-2.5 shrink-0">
          <div className="inline-flex items-center justify-center gap-2 px-3 py-1 rounded-full bg-white dark:bg-[#181818] border border-slate-200 dark:border-[#2e2e2e] text-xs font-semibold text-slate-700 dark:text-[#D8D8D8]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#FFB347] dark:bg-[#5DD62C] shrink-0" />
            <span>Department of Computer and Communication Engineering</span>
          </div>

          <h1 className="text-2xl sm:text-[28px] font-bold tracking-tight text-slate-900 dark:text-[#F8F8F8] leading-snug flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-2">
            <span className="shrink-0">CCE PGPA</span>
            <span className="inline-block relative h-[1.3em] overflow-hidden text-[#E69528] dark:text-[#5DD62C] text-center sm:text-left min-w-0 sm:min-w-[260px]">
              <span key={wordIndex} className="inline-block animate-word-flip">
                {ROTATING_WORDS[wordIndex]}
              </span>
            </span>
          </h1>

          <p className="pgpa-body text-slate-500 dark:text-[#A3A3A3] max-w-xl mx-auto font-normal">
            Select your portal to manage PGPA submissions, mentor audits, and department records.
          </p>
        </section>

        {/* Signed Out Confirmation Notice */}
        {justSignedOut && !user && (
          <div
            id="signed-out-success-alert"
            role="status"
            className="w-full max-w-2xl mx-auto mt-5 shrink-0 rounded-xl border border-emerald-200 bg-emerald-50 dark:border-emerald-800/60 dark:bg-emerald-950/40 px-4 py-2.5 text-xs sm:text-[13px] text-emerald-800 dark:text-emerald-300 flex items-center justify-between gap-2"
          >
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-emerald-500 shrink-0" />
              <span className="font-medium">Signed out safely.</span>
            </div>
            <button
              type="button"
              onClick={() => setDismissed(true)}
              className="text-emerald-700 dark:text-emerald-300 hover:text-emerald-950 dark:hover:text-emerald-100 text-sm font-semibold p-1 min-h-[32px] min-w-[32px]"
              aria-label="Dismiss message"
            >
              &times;
            </button>
          </div>
        )}

        {/* Portal Selection Cards */}
        <div className="grid gap-4 sm:gap-5 w-full grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 max-w-6xl mx-auto mt-6 sm:mt-8">
          {publicPortals.map((roleKey) => {
            const cfg = ROLE_CONFIGS[roleKey];
            const theme = PORTAL_CARD_THEMES[roleKey] || PORTAL_CARD_THEMES.student;
            const meta = PORTAL_CARD_METADATA[roleKey] || PORTAL_CARD_METADATA.student;

            const isAuthorized = Boolean(
              user && (user.role === roleKey || (user.role === "hod" && roleKey === "mentor"))
            );
            const cardHref = isAuthorized ? cfg.dashboardPath : cfg.path;
            const ctaLabel = isAuthorized
              ? `Open ${cfg.shortTitle} Dashboard`
              : cfg.ctaText;

            // Dynamic badge text for HOD's mentor view
            const badgeLabel =
              user && user.role === "hod" && roleKey === "mentor"
                ? "11 Assigned Mentees"
                : cfg.badgeText;

            // Dynamic description text for HOD's mentor view
            const descriptionText =
              user && user.role === "hod" && roleKey === "mentor"
                ? "Review assigned students, verify evidence and provide remarks."
                : meta.description;

            return (
              <Link
                key={roleKey}
                href={cardHref}
                id={`portal-card-${roleKey}`}
                className={`group relative flex flex-col justify-between rounded-2xl border ${theme.cardBorder} dark:border-[#2e2e2e] ${theme.hoverBorder} bg-white dark:bg-[#181818] p-5 sm:p-6 shadow-xs hover:shadow-sm transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 ${theme.focusRing} w-full min-h-[196px] active:scale-[0.99]`}
              >
                <div className="flex-1 flex flex-col">
                  {/* Card Header: Role Icon & Official Badge */}
                  <div className="flex items-center justify-between gap-2 mb-3.5">
                    <div
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${theme.iconBg} ${theme.iconText} transition-colors`}
                    >
                      {roleKey === "student" && (
                        <svg
                          className="h-5 w-5"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth={2}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        >
                          <path d="M22 10v6M2 10l10-5 10 5-10 5z" />
                          <path d="M6 12v5c3 3 9 3 12 0v-5" />
                        </svg>
                      )}
                      {roleKey === "mentor" && (
                        <svg
                          className="h-5 w-5"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth={2}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        >
                          <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
                          <circle cx="9" cy="7" r="4" />
                          <polyline points="16 11 18 13 22 9" />
                        </svg>
                      )}
                      {roleKey === "hod" && (
                        <svg
                          className="h-5 w-5"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth={2}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        >
                          <path d="M3 21h18" />
                          <path d="M5 21V7l7-4 7 4v14" />
                          <path d="M9 10a2 2 0 1 0 4 0 2 2 0 1 0-4 0" />
                          <path d="M9 21v-5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v5" />
                        </svg>
                      )}
                    </div>

                    <span
                      className={`text-xs font-semibold px-2.5 py-0.5 rounded-full border ${theme.badgeBg} ${theme.badgeText}`}
                    >
                      {badgeLabel}
                    </span>
                  </div>

                  {/* Title & Description */}
                  <h2 className="pgpa-h3 text-slate-900 dark:text-[#F8F8F8]">
                    {cfg.portalTitle}
                  </h2>
                  <p className="pgpa-label text-slate-500 dark:text-[#A3A3A3] mt-1.5 leading-relaxed">
                    {descriptionText}
                  </p>
                </div>

                {/* Bottom CTA Button */}
                <div className="pt-5 mt-auto">
                  <div
                    className={`w-full min-h-[42px] py-2 px-4 rounded-xl font-bold text-xs sm:text-[13px] text-center flex items-center justify-center gap-2 transition-all ${theme.buttonBg} group-hover:opacity-95`}
                  >
                    <span>{ctaLabel}</span>
                    <svg
                      className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                      strokeWidth={2}
                    >
                      <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
                    </svg>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      </main>

      {/* 3. FineWorks Minimalist Footer with Centered Admin Login Entry */}
      <FineWorksFooter enableAdminLoginEntry={true} />
    </div>
  );
}

function PortalSelectionFallback() {
  return (
    <div className="w-full min-h-[100dvh] flex flex-col justify-between bg-slate-50 dark:bg-slate-950 p-6 animate-pulse">
      <div className="h-10 w-48 bg-slate-200 dark:bg-slate-800 rounded-lg mx-auto" />
      <div className="max-w-4xl mx-auto w-full grid grid-cols-1 sm:grid-cols-3 gap-6">
        <div className="h-64 bg-slate-200 dark:bg-slate-800 rounded-2xl" />
        <div className="h-64 bg-slate-200 dark:bg-slate-800 rounded-2xl" />
        <div className="h-64 bg-slate-200 dark:bg-slate-800 rounded-2xl" />
      </div>
      <div className="h-6 w-32 bg-slate-200 dark:bg-slate-800 rounded mx-auto" />
    </div>
  );
}

export const PortalSelection: React.FC = () => {
  return (
    <Suspense fallback={<PortalSelectionFallback />}>
      <PortalSelectionContent />
    </Suspense>
  );
};
