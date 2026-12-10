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
  const roleLabelMap: Record<string, string> = {
    student: "Student",
    mentor: "Mentor",
    hod: "HOD",
    admin: "Admin",
  };

  const roleLabel = role ? roleLabelMap[role] : null;

  const textSizes = {
    sm: "text-sm",
    md: "text-sm sm:text-base",
    lg: "text-base sm:text-lg",
  };

  const logoSizes = {
    sm: "h-7 w-7",
    md: "h-7 w-7 sm:h-8 sm:w-8",
    lg: "h-9 w-9 sm:h-10 sm:w-10",
  };

  const brandBlock = (
    <div className={`inline-flex items-center gap-2.5 min-w-0 max-w-full ${className}`}>
      <img
        src="/websitelogo.png"
        alt="CCE Logo"
        className={`${logoSizes[size]} object-contain shrink-0`}
      />

      <div className="flex flex-col min-w-0 flex-1 leading-tight overflow-hidden">
        <div className="flex items-center gap-2 min-w-0">
          <span className={`font-semibold tracking-tight text-text-primary truncate ${textSizes[size]}`}>
            CCE-PGPA
          </span>

          {roleLabel && (
            <span className="hidden min-[414px]:inline-flex items-center px-1.5 py-0.5 rounded text-[11px] font-medium bg-surface-elevated text-text-secondary border border-border-subtle shrink-0">
              {roleLabel}
            </span>
          )}
        </div>

        {showDepartment && (
          <span className="text-xs text-text-secondary font-normal truncate mt-0.5">
            Department of Computer and Communication Engineering
          </span>
        )}
      </div>
    </div>
  );

  return (
    <div className="flex items-center min-w-0 flex-1 overflow-hidden">
      {href ? (
        <Link
          href={href}
          className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-md min-w-0 max-w-full"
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
