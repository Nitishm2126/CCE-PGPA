"use client";

import React from "react";
import { FineWorksBrand } from "@/components/shared/FineWorksBrand";

/**
 * Shared uniform dimensions for square icon buttons in the top header across
 * 320px, 360px, 375px, 390px, 414px, 430px and desktop viewports.
 */
export const HEADER_ICON_BTN_CLASS =
  "relative flex h-8 w-8 min-[400px]:h-9 min-[400px]:w-9 shrink-0 items-center justify-center rounded-md border border-border-subtle bg-surface text-text-secondary hover:text-text-primary hover:bg-surface-hover transition-colors cursor-pointer";

export const HEADER_ICON_SVG_CLASS = "h-3.5 w-3.5 min-[360px]:h-4 min-[360px]:w-4 shrink-0";

interface PortalHeaderProps {
  role: "student" | "mentor" | "hod" | "admin";
  showDepartment?: boolean;
  maxWidthClass?: "max-w-6xl" | "max-w-7xl";
  mobileBreakpoint?: "md" | "lg";
  onOpenMobileMenu?: () => void;
  mobileMenuAriaLabel?: string;
  mobileActions: React.ReactNode;
  desktopActions: React.ReactNode;
}

export const PortalHeader: React.FC<PortalHeaderProps> = ({
  role,
  showDepartment = true,
  maxWidthClass = "max-w-7xl",
  mobileBreakpoint = "md",
  onOpenMobileMenu,
  mobileMenuAriaLabel = "Open navigation menu",
  mobileActions,
  desktopActions,
}) => {
  const hideBelowDesktop = mobileBreakpoint === "lg" ? "hidden lg:flex" : "hidden md:flex";
  const showOnlyMobile = mobileBreakpoint === "lg" ? "flex lg:hidden" : "flex md:hidden";
  const hamburgerBreak = mobileBreakpoint === "lg" ? "lg:hidden" : "md:hidden";

  return (
    <header className="sticky top-0 z-40 w-full bg-surface border-b border-border-subtle transition-colors">
      <div
        className={`mx-auto ${maxWidthClass} h-14 sm:h-16 px-2.5 min-[375px]:px-3.5 sm:px-6 lg:px-8 flex items-center justify-between gap-1.5 min-[375px]:gap-2.5 sm:gap-4`}
      >
        {/* Left: Hamburger Menu + Brand & Department Title (flex-1 min-w-0 prevents clipping/collision) */}
        <div className="flex items-center gap-1.5 min-[375px]:gap-2.5 min-w-0 flex-1">
          {onOpenMobileMenu && (
            <button
              type="button"
              onClick={onOpenMobileMenu}
              aria-label={mobileMenuAriaLabel}
              className={`${hamburgerBreak} ${HEADER_ICON_BTN_CLASS}`}
            >
              <svg className={HEADER_ICON_SVG_CLASS} fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            </button>
          )}

          <FineWorksBrand role={role} showDepartment={showDepartment} size="md" />
        </div>

        {/* Right Mobile Actions (< md / < lg) */}
        <div className={`${showOnlyMobile} items-center gap-1 min-[375px]:gap-1.5 shrink-0`}>
          {mobileActions}
        </div>

        {/* Right Desktop Actions (>= md / >= lg) */}
        <div className={`${hideBelowDesktop} items-center gap-2.5 shrink-0`}>
          {desktopActions}
        </div>
      </div>
    </header>
  );
};
