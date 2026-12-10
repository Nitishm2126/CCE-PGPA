"use client";

import React from "react";
import Link from "next/link";

interface FineWorksFooterProps {
  className?: string;
  enableAdminLoginEntry?: boolean;
}

export const FineWorksFooter: React.FC<FineWorksFooterProps> = ({
  className = "",
  enableAdminLoginEntry = false,
}) => {
  return (
    <footer
      className={`w-full shrink-0 border-t border-border-subtle bg-surface py-3.5 px-4 sm:px-6 transition-colors ${className}`}
    >
      <div className="mx-auto max-w-5xl flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-center text-xs text-text-muted">
        <span>
          &copy; 2026 Department of CCE, Sri Sairam Engineering College. Developed by{" "}
          <a
            href="https://fineworks-hub.vercel.app/"
            target="_blank"
            rel="noopener noreferrer"
            className="text-text-secondary hover:text-accent hover:underline font-medium"
          >
            FineWorks
          </a>
          .
        </span>
        {enableAdminLoginEntry && (
          <Link
            href="/login/admin"
            className="text-text-muted hover:text-accent hover:underline transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent rounded"
            title="Admin Login"
          >
            Admin
          </Link>
        )}
      </div>
    </footer>
  );
};
