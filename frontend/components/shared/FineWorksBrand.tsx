"use client";

import React from "react";
import Link from "next/link";

interface FineWorksBrandProps {
  role?: "student" | "mentor" | "hod" | "admin";
  showDepartment?: boolean;
  size?: "sm" | "md" | "lg";
  href?: string;
  className?: string;
}

export const FineWorksBrand: React.FC<FineWorksBrandProps> = ({
  role,
  showDepartment = false,
  size = "md",
  href = "/",
  className = "",
}) => {
  const roleLabelMap: Record<string, { label: string; badgeClass: string }> = {
    student: {
      label: "Student",
      badgeClass: "bg-blue-50 text-blue-700 border-blue-200 dark:bg-[#181818] dark:text-[#F5F5F5] dark:border-[#292929]",
    },
    mentor: {
      label: "Mentor",
      badgeClass: "bg-sky-50 text-sky-700 border-sky-200 dark:bg-[#181818] dark:text-[#F5F5F5] dark:border-[#292929]",
    },
    hod: {
      label: "HOD",
      badgeClass: "bg-[#FFB347]/15 text-[#1E2A33] border-[#FFB347]/40 dark:bg-[#181818] dark:text-[#5DD62C] dark:border-[#292929]",
    },
    admin: {
      label: "Admin",
      badgeClass: "bg-slate-100 text-slate-700 border-slate-200 dark:bg-[#181818] dark:text-[#F5F5F5] dark:border-[#292929]",
    },
  };

  const roleMeta = role ? roleLabelMap[role] : null;

  const textSizes = {
    sm: "text-[13px] min-[375px]:text-sm",
    md: "text-[13px] min-[375px]:text-sm sm:text-base",
    lg: "text-base sm:text-lg",
  };

  const logoSizes = {
    sm: "h-6 w-6 min-[360px]:h-7 min-[360px]:w-7",
    md: "h-6 w-6 min-[360px]:h-7 min-[360px]:w-7 sm:h-8 sm:w-8",
    lg: "h-8 w-8 sm:h-10 sm:w-10",
  };

  const brandBlock = (
    <div className={`inline-flex items-center gap-1.5 min-[375px]:gap-2.5 min-w-0 max-w-full ${className}`}>
      {/* Official Website Logo */}
      <img
        src="/websitelogo.png"
        alt="CCE Logo"
        className={`${logoSizes[size]} object-contain shrink-0`}
      />

      {/* Wordmark, Role Pill & Department Identity */}
      <div className="flex flex-col min-w-0 flex-1 leading-tight overflow-hidden">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className={`font-bold tracking-tight text-slate-900 dark:text-[#F8F8F8] truncate ${textSizes[size]}`}>
            CCE-PGPA
          </span>

          {roleMeta && (
            <span
              className={`hidden min-[414px]:inline-flex items-center px-1.5 py-0.5 rounded-md text-[11px] font-medium border shrink-0 ${roleMeta.badgeClass}`}
            >
              {roleMeta.label}
            </span>
          )}
        </div>

        {showDepartment && (
          <>
            <span className="sm:hidden text-[11px] text-slate-500 dark:text-[#A3A3A3] font-normal truncate mt-0.5">
              Dept. of CCE
            </span>
            <span className="hidden sm:block text-xs text-slate-500 dark:text-[#A3A3A3] font-normal truncate mt-0.5">
              Department of Computer and Communication Engineering
            </span>
          </>
        )}
      </div>
    </div>
  );

  return (
    <div className="flex items-center min-w-0 flex-1 overflow-hidden">
      {href ? (
        <Link
          href={href}
          className="group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFB347] dark:focus-visible:ring-[#5DD62C] rounded-lg min-w-0 max-w-full"
        >
          {brandBlock}
        </Link>
      ) : (
        brandBlock
      )}
    </div>
  );
};

export const AppBrand = FineWorksBrand;

