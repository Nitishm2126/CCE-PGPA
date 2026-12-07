"use client";

import React from "react";
import { StudentDetailResponse } from "@/types/auth";
import { ThemeToggle } from "@/components/ThemeToggle";
import { StudentNotificationBell } from "@/components/notifications/StudentNotificationBell";
import { StudentSubmissionRequestItem } from "@/types/component-requests";
import {
  HEADER_ICON_BTN_CLASS,
  HEADER_ICON_SVG_CLASS,
  PortalHeader,
} from "@/components/shared/PortalHeader";

interface StudentHeaderProps {
  studentData: StudentDetailResponse | null;
  fallbackName?: string;
  onOpenMenu: () => void;
  onOpenProfile: () => void;
  onSubmitClick: () => void;
  onLogout?: () => void;
  onOpenMessages?: () => void;
  onNavigateToEvents?: (eventId?: string, action?: "details" | "register") => void;
  onNavigateToComponentSubmit?: (request: StudentSubmissionRequestItem) => void;
  unreadMessagesCount?: number;
  activeTab?: string;
  notifRefreshKey?: number;
}

export const StudentHeader: React.FC<StudentHeaderProps> = ({
  studentData,
  fallbackName = "Student",
  onOpenMenu,
  onOpenProfile,
  onSubmitClick,
  onLogout,
  onOpenMessages,
  onNavigateToEvents,
  onNavigateToComponentSubmit,
  unreadMessagesCount = 0,
  activeTab,
  notifRefreshKey,
}) => {
  const fullName = studentData?.full_name || fallbackName;
  const initials =
    fullName
      .split(" ")
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase())
      .join("") || "ST";

  const sharedUtilityIcons = (
    <>
      <StudentNotificationBell
        onNavigateToEvent={onNavigateToEvents}
        onNavigateToComponentSubmit={onNavigateToComponentSubmit}
        refreshKey={notifRefreshKey}
      />

      <ThemeToggle size="sm" />

      {onOpenMessages && (
        <button
          type="button"
          onClick={onOpenMessages}
          aria-label="View messages and remarks"
          title="Messages & Remarks"
          className={HEADER_ICON_BTN_CLASS}
        >
          <svg
            className={`${HEADER_ICON_SVG_CLASS} text-[#1E2A33] dark:text-[#5DD62C]`}
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
            strokeWidth={2}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M8.625 12a.375.375 0 11-.75 0 .375.375 0 01.75 0zm0 0H8.25m4.125 0a.375.375 0 11-.75 0 .375.375 0 01.75 0zm0 0H12m4.125 0a.375.375 0 11-.75 0 .375.375 0 01.75 0zm0 0h-.375M21 12c0 4.556-4.03 8.25-9 8.25a9.764 9.764 0 01-2.555-.337A5.972 5.972 0 015.41 20.97a.75.75 0 01-.974-.974 5.96 5.96 0 01.996-3.036A7.48 7.48 0 013 12c0-4.556 4.03-8.25 9-8.25s9 3.694 9 8.25z"
            />
          </svg>
          {unreadMessagesCount > 0 && (
            <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white">
              {unreadMessagesCount}
            </span>
          )}
        </button>
      )}
    </>
  );

  return (
    <PortalHeader
      role="student"
      showDepartment={true}
      maxWidthClass="max-w-6xl"
      mobileBreakpoint="md"
      onOpenMobileMenu={onOpenMenu}
      mobileMenuAriaLabel="Open student navigation menu"
      mobileActions={
        <>
          {sharedUtilityIcons}

          {onLogout && (
            <button
              type="button"
              onClick={onLogout}
              id="student-header-signout-mobile"
              aria-label="Sign Out"
              title="Sign Out"
              className="flex h-7 w-7 min-[360px]:h-8 min-[360px]:w-8 min-[400px]:h-9 min-[400px]:w-9 shrink-0 items-center justify-center rounded-lg border border-rose-200 dark:border-rose-900/60 bg-rose-50/60 dark:bg-rose-950/30 text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-900/50 active:scale-95 transition-all cursor-pointer"
            >
              <svg className={HEADER_ICON_SVG_CLASS} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 9V5.25A2.25 2.25 0 0013.5 3h-6a2.25 2.25 0 00-2.25 2.25v13.5A2.25 2.25 0 007.5 21h6a2.25 2.25 0 002.25-2.25V15m3 0l3-3m0 0l-3-3m3 3H9" />
              </svg>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenProfile}
            aria-label={`View profile for ${fullName}`}
            className={`${HEADER_ICON_BTN_CLASS} rounded-full font-bold text-[11px] min-[375px]:text-xs`}
          >
            {initials}
          </button>
        </>
      }
      desktopActions={
        <>
          <div className="flex flex-col items-end text-right mr-1">
            <span className="text-[13px] font-semibold text-slate-900 dark:text-[#F8F8F8] leading-tight">
              {fullName}
            </span>
            <span className="text-xs text-slate-500 dark:text-[#A3A3A3] font-normal leading-tight mt-0.5">
              {studentData?.profile?.register_number || studentData?.email || "Student"}
            </span>
          </div>

          {sharedUtilityIcons}

          {activeTab !== "submit" && (
            <button
              type="button"
              id="student-header-submit-btn"
              onClick={onSubmitClick}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#337418] hover:bg-[#2a6113] dark:bg-[#5DD62C] dark:hover:bg-[#4ec224] text-white dark:text-[#0F0F0F] text-xs font-semibold px-3.5 h-9 active:scale-95 transition-all cursor-pointer shrink-0"
            >
              <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
              </svg>
              <span>Submit Activity</span>
            </button>
          )}

          {onLogout && (
            <button
              type="button"
              onClick={onLogout}
              id="student-header-signout"
              aria-label="Sign Out"
              title="Sign Out"
              className="inline-flex h-9 items-center justify-center px-3 rounded-lg border border-rose-200 dark:border-rose-900/60 bg-rose-50/60 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/50 active:scale-95 transition-all cursor-pointer shrink-0 gap-1.5 text-xs font-semibold"
            >
              <svg className="h-4 w-4 text-rose-600 dark:text-rose-400 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 9V5.25A2.25 2.25 0 0013.5 3h-6a2.25 2.25 0 00-2.25 2.25v13.5A2.25 2.25 0 007.5 21h6a2.25 2.25 0 002.25-2.25V15m3 0l3-3m0 0l-3-3m3 3H9" />
              </svg>
              <span>Sign Out</span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenProfile}
            aria-label={`View profile for ${fullName}`}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 dark:bg-[#202020] hover:bg-slate-200 dark:hover:bg-[#282828] border border-slate-200 dark:border-[#2e2e2e] text-slate-700 dark:text-[#F8F8F8] font-bold text-xs active:scale-95 transition-all cursor-pointer"
          >
            {initials}
          </button>
        </>
      }
    />
  );
};
