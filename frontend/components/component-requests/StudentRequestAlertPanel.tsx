"use client";

import React, { useState } from "react";
import { StudentSubmissionRequestItem } from "@/types/component-requests";
import { ComponentIcon } from "@/components/component-requests/ComponentIconBadge";
import {
  ArrowRight,
  Bell,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Lock,
} from "lucide-react";

interface StudentRequestAlertPanelProps {
  requests: StudentSubmissionRequestItem[];
  onSubmitNow: (request: StudentSubmissionRequestItem) => void;
  onMarkRead: (requestId: string) => void;
  activeRequestId?: string | null;
}

export const StudentRequestAlertPanel: React.FC<StudentRequestAlertPanelProps> = ({
  requests,
  onSubmitNow,
  onMarkRead,
  activeRequestId,
}) => {
  const [showAllStrip, setShowAllStrip] = useState<boolean>(false);
  const [expandedMsgIds, setExpandedMsgIds] = useState<Record<string, boolean>>({});

  if (!requests || requests.length === 0) return null;

  // Newly published unread pending requests (shown prominently until student reads/submits)
  const unreadPending = requests.filter(
    (r) => !r.is_read && !r.is_submitted && !r.is_deadline_passed && r.id !== activeRequestId
  );

  // Remaining active requests (already read, submitted, or deadline passed)
  const secondaryRequests = requests.filter(
    (r) => !unreadPending.some((u) => u.id === r.id) && r.id !== activeRequestId
  );

  const renderRequestCard = (req: StudentSubmissionRequestItem, prominent: boolean) => {
    const isSubmitted = req.is_submitted;
    const isExpired = req.is_deadline_passed && !isSubmitted;
    const canSubmit = req.can_submit && !isSubmitted;
    const hasLongMessage = (req.message || "").length > 120;
    const isExpanded = Boolean(expandedMsgIds[req.id]);

    return (
      <div
        key={req.id}
        className={`rounded-2xl border p-4 sm:p-5 transition-colors ${
          prominent
            ? "border-[#FFB347]/70 dark:border-[#5DD62C]/40 bg-white dark:bg-[#181818] shadow-xs"
            : "border-slate-200 dark:border-[#2e2e2e] bg-white dark:bg-[#181818]"
        }`}
      >
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
          <div className="flex items-start gap-3.5 min-w-0 flex-1">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border ${
                isSubmitted
                  ? "bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-[#5DD62C] border-emerald-200 dark:border-emerald-800/60"
                  : isExpired
                  ? "bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800/60"
                  : "bg-[#FFB347]/20 dark:bg-[#5DD62C]/15 text-[#1E2A33] dark:text-[#5DD62C] border-[#FFB347]/50 dark:border-[#5DD62C]/30"
              }`}
            >
              <ComponentIcon slug={req.component_slug} className="w-5 h-5" />
            </div>

            <div className="min-w-0 flex-1 space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-[#A3A3A3]">
                  {req.component_name}
                </span>
                {prominent && (
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#FFB347]/25 dark:bg-[#5DD62C]/15 text-[#1E2A33] dark:text-[#5DD62C] border border-[#FFB347]/60 dark:border-[#5DD62C]/30">
                    New Request
                  </span>
                )}
                {isSubmitted ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-[#5DD62C] border border-emerald-200 dark:border-emerald-800/60">
                    <CheckCircle2 className="w-3 h-3" />
                    Submitted
                  </span>
                ) : isExpired ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800/60">
                    <Clock className="w-3 h-3" />
                    Deadline Passed
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60">
                    Pending Submission
                  </span>
                )}
              </div>

              <h3 className="pgpa-h3 text-slate-900 dark:text-[#F8F8F8]">
                {req.title}
              </h3>

              {/* Scannable Metadata Row: Semester & Deadline */}
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-600 dark:text-[#B0B0B0]">
                <span>
                  Semester:{" "}
                  <strong className="text-slate-900 dark:text-[#F8F8F8]">
                    {req.semester_display_name}
                  </strong>
                </span>
                <span className="inline-flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span>
                    Deadline:{" "}
                    <strong
                      className={
                        isExpired
                          ? "text-rose-600 dark:text-rose-400"
                          : "text-slate-900 dark:text-[#F8F8F8]"
                      }
                    >
                      {req.deadline_ist}
                    </strong>
                  </span>
                </span>
              </div>

              {/* Instructions with Progressive Disclosure if Long */}
              <div className="space-y-1">
                <p
                  className={`text-xs sm:text-[13px] text-slate-600 dark:text-[#B0B0B0] leading-relaxed ${
                    !isExpanded && hasLongMessage ? "line-clamp-2" : ""
                  }`}
                >
                  {req.message}
                </p>
                {hasLongMessage && (
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedMsgIds((prev) => ({ ...prev, [req.id]: !prev[req.id] }))
                    }
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#E69528] dark:text-[#5DD62C] hover:underline cursor-pointer"
                  >
                    <span>{isExpanded ? "Hide instructions" : "Read full instructions"}</span>
                    {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                  </button>
                )}
              </div>

              {!isSubmitted && req.submission_disabled_reason && (
                <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 dark:text-amber-300 pt-0.5">
                  <Lock className="w-3.5 h-3.5 shrink-0" />
                  <span>{req.submission_disabled_reason}</span>
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0 self-start md:self-center">
            {prominent && (
              <button
                type="button"
                onClick={() => onMarkRead(req.id)}
                className="px-3.5 py-2 min-h-[40px] rounded-xl border border-slate-200 dark:border-[#2e2e2e] hover:bg-slate-50 dark:hover:bg-[#222222] text-xs font-semibold text-slate-600 dark:text-[#D8D8D8] transition-colors cursor-pointer"
              >
                Mark as Read
              </button>
            )}

            {isSubmitted ? (
              <span className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-[#5DD62C] text-xs font-bold">
                <CheckCircle2 className="w-4 h-4" />
                <span>Submitted</span>
              </span>
            ) : (
              <button
                type="button"
                disabled={!canSubmit}
                onClick={() => onSubmitNow(req)}
                className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold transition-all min-h-[40px] ${
                  canSubmit
                    ? "bg-[#FFB347] hover:bg-[#FFA21A] text-[#1E2A33] border border-[#FFA21A] dark:bg-[#5DD62C] dark:hover:bg-[#4cb824] dark:text-[#0F0F0F] dark:border-[#5DD62C] active:scale-[0.98] cursor-pointer"
                    : "bg-slate-200 dark:bg-[#252525] text-slate-500 dark:text-[#808080] border border-slate-300 dark:border-[#333] cursor-not-allowed opacity-70"
                }`}
              >
                <span>Submit Now</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-3">
      {/* Prominent Unread Submission Request Notices (Only shown once before read/submitted) */}
      {unreadPending.length > 0 && (
        <div className="space-y-2.5">
          {unreadPending.map((req) => renderRequestCard(req, true))}
        </div>
      )}

      {/* Compact Persistent Bar for Active Read / Completed Requests */}
      {secondaryRequests.length > 0 && (
        <div className="rounded-2xl border border-slate-200 dark:border-[#292929] bg-white dark:bg-[#141414] overflow-hidden shadow-2xs">
          <button
            type="button"
            onClick={() => setShowAllStrip((v) => !v)}
            className="w-full px-4 py-2.5 flex items-center justify-between gap-3 text-left hover:bg-slate-50 dark:hover:bg-[#1a1a1a] transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-2 min-w-0">
              <Bell className="w-4 h-4 text-[#1E2A33] dark:text-[#5DD62C] shrink-0" />
              <span className="text-xs font-bold text-slate-900 dark:text-[#F5F5F5] truncate">
                Active Component Submission Requests ({secondaryRequests.length})
              </span>
              {secondaryRequests.some((r) => !r.is_submitted) && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60 shrink-0">
                  {secondaryRequests.filter((r) => !r.is_submitted).length} Pending
                </span>
              )}
            </div>
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400 shrink-0">
              <span>{showAllStrip ? "Hide" : "View"}</span>
              {showAllStrip ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </span>
          </button>

          {showAllStrip && (
            <div className="p-3 pt-0 space-y-2.5 border-t border-slate-100 dark:border-[#242424]">
              <div className="pt-2.5 space-y-2.5">
                {secondaryRequests.map((req) => renderRequestCard(req, false))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
