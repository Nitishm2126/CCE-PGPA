import React from "react";
import { notFound } from "next/navigation";
import { RoleLoginForm } from "@/components/RoleLoginForm";
import { UserRole } from "@/types/auth";
import { ROLE_CONFIGS, ALL_ROLES } from "@/lib/role-config";
import type { Metadata } from "next";

const VALID_ROLES = ALL_ROLES;

export function generateStaticParams() {
  return [
    { role: "student" },
    { role: "mentor" },
    { role: "hod" },
    { role: "admin" },
  ];
}

interface PageProps {
  params: Promise<{ role: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { role } = await params;
  if (!VALID_ROLES.includes(role as UserRole)) {
    return {
      title: "Login - CCE-PGPA",
    };
  }
  const config = ROLE_CONFIGS[role as UserRole];
  return {
    title: `${config.portalTitle} - CCE-PGPA Management System`,
    description: config.description,
  };
}

async function RoleSpecificLoginContent({ params }: PageProps) {
  const { role } = await params;

  if (!VALID_ROLES.includes(role as UserRole)) {
    notFound();
  }

  return <RoleLoginForm key={role} role={role as UserRole} />;
}

function RoleLoginSkeleton() {
  return (
    <div className="w-full min-h-[100dvh] flex flex-col justify-between bg-surface-elevated text-text-primary">
      <header className="w-full border-b border-border-subtle bg-surface h-14 sm:h-16 px-4 sm:px-6">
        <div className="mx-auto max-w-5xl h-full flex items-center justify-between">
          <div className="h-8 w-44 bg-surface-elevated border border-border-subtle rounded animate-pulse" />
          <div className="h-8 w-8 bg-surface-elevated border border-border-subtle rounded animate-pulse" />
        </div>
      </header>

      <main className="w-full max-w-[440px] mx-auto px-4 sm:px-6 flex-1 flex flex-col justify-center py-6 sm:py-10 min-h-0">
        <div className="w-full flex items-center justify-between mb-4 text-xs sm:text-[13px]">
          <span className="text-text-muted">&larr; All Portals</span>
        </div>

        <div className="w-full rounded-lg border border-border-subtle bg-surface p-5 sm:p-7 animate-pulse">
          <div className="pb-4 border-b border-border-subtle mb-5 space-y-2">
            <div className="h-6 w-40 bg-surface-elevated rounded" />
            <div className="h-3.5 w-56 bg-surface-elevated rounded" />
          </div>

          <div className="space-y-4">
            <div>
              <div className="h-3 w-28 bg-surface-elevated rounded mb-1.5" />
              <div className="h-[42px] w-full bg-surface-elevated rounded-md" />
            </div>
            <div>
              <div className="h-3 w-24 bg-surface-elevated rounded mb-1.5" />
              <div className="h-[42px] w-full bg-surface-elevated rounded-md" />
            </div>
            <div className="pt-2">
              <div className="h-[42px] w-full bg-accent/25 rounded-md" />
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

export default function RoleSpecificLoginPage({ params }: PageProps) {
  return (
    <React.Suspense fallback={<RoleLoginSkeleton />}>
      <RoleSpecificLoginContent params={params} />
    </React.Suspense>
  );
}
