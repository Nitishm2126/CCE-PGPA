"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import { useRouter } from "next/navigation";
import { StudentNotificationItem } from "@/types/notifications";
import { StudentSubmissionRequestItem } from "@/types/component-requests";
import { notificationsApi } from "@/lib/notifications-api";
import { componentRequestsApi } from "@/lib/component-requests-api";
import { resolveEventAssetUrl } from "@/lib/events-api";
import { getStoredToken } from "@/lib/api-client";
import { ComponentIcon } from "@/components/component-requests/ComponentIconBadge";
import {
  ArrowRight,
  Bell,
  Calendar,
  CheckCircle2,
  Clock,
  Lock,
  Paperclip,
  X,
} from "lucide-react";

interface StudentNotificationBellProps {
  onNavigateToEvent?: (eventId?: string, action?: "details" | "register") => void;
  onNavigateToComponentSubmit?: (request: StudentSubmissionRequestItem) => void;
  refreshKey?: number;
}

export const StudentNotificationBell: React.FC<StudentNotificationBellProps> = ({
  onNavigateToEvent,
  onNavigateToComponentSubmit,
  refreshKey = 0,
}) => {
  const router = useRouter();
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const [isOpen, setIsOpen] = useState<boolean>(false);
  const [notifications, setNotifications] = useState<StudentNotificationItem[]>([]);
  const [submissionRequests, setSubmissionRequests] = useState<StudentSubmissionRequestItem[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [filter, setFilter] = useState<"all" | "unread">("all");
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  const computeCombinedUnread = useCallback(
    (generalList: StudentNotificationItem[], reqList: StudentSubmissionRequestItem[]) => {
      const nonRequestUnread = generalList.filter(
        (n) => !n.is_read && !n.cta_url?.startsWith("/student?tab=submit&requestId=")
      ).length;
      const reqUnread = reqList.filter(
        (r) => !r.is_read && !r.is_submitted && !r.is_deadline_passed
      ).length;
      return nonRequestUnread + reqUnread;
    },
    []
  );

  useEffect(() => {
    let active = true;
    const run = () => {
      Promise.allSettled([
        notificationsApi.listStudentNotifications(),
        componentRequestsApi.listStudentRequests(),
      ]).then(([notifRes, reqRes]) => {
        if (!active) return;
        const generalList =
          notifRes.status === "fulfilled" && Array.isArray(notifRes.value?.notifications)
            ? notifRes.value.notifications
            : [];
        const reqList =
          reqRes.status === "fulfilled" && Array.isArray(reqRes.value?.requests)
            ? reqRes.value.requests
            : [];
        setNotifications(generalList);
        setSubmissionRequests(reqList);
        setUnreadCount(computeCombinedUnread(generalList, reqList));
      });
    };
    run();
    const interval = setInterval(run, 30000);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [computeCombinedUnread, refreshKey]);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    Promise.allSettled([
      notificationsApi.listStudentNotifications(),
      componentRequestsApi.listStudentRequests(),
    ]).then(([notifRes, reqRes]) => {
      if (!active) return;
      const generalList =
        notifRes.status === "fulfilled" && Array.isArray(notifRes.value?.notifications)
          ? notifRes.value.notifications
          : [];
      const reqList =
        reqRes.status === "fulfilled" && Array.isArray(reqRes.value?.requests)
          ? reqRes.value.requests
          : [];
      setNotifications(generalList);
      setSubmissionRequests(reqList);
      setUnreadCount(computeCombinedUnread(generalList, reqList));
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [isOpen, computeCombinedUnread]);

  // Click outside listener
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    if (isOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [isOpen]);

  const handleMarkAsRead = async (notif: StudentNotificationItem) => {
    if (notif.is_read) return;
    try {
      await notificationsApi.markAsRead(notif.id);
      setNotifications((prev) => {
        const next = prev.map((n) =>
          n.id === notif.id ? { ...n, is_read: true, read_at: new Date().toISOString() } : n
        );
        setUnreadCount(computeCombinedUnread(next, submissionRequests));
        return next;
      });
    } catch (e) {
      console.warn("Failed to mark notification as read", e);
    }
  };

  const handleMarkRequestRead = async (req: StudentSubmissionRequestItem) => {
    if (req.is_read) return;
    try {
      await componentRequestsApi.markRequestRead(req.id);
      setSubmissionRequests((prev) => {
        const next = prev.map((r) =>
          r.id === req.id ? { ...r, is_read: true, read_at: new Date().toISOString() } : r
        );
        setUnreadCount(computeCombinedUnread(notifications, next));
        return next;
      });
    } catch (e) {
      console.warn("Failed to mark request notification as read", e);
    }
  };

  const handleMarkAllAsRead = async () => {
    try {
      await notificationsApi.markAllAsRead();
      const unreadReqs = submissionRequests.filter((r) => !r.is_read);
      if (unreadReqs.length > 0) {
        await Promise.allSettled(unreadReqs.map((r) => componentRequestsApi.markRequestRead(r.id)));
      }
      const now = new Date().toISOString();
      setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true, read_at: now })));
      setSubmissionRequests((prev) => prev.map((r) => ({ ...r, is_read: true, read_at: now })));
      setUnreadCount(0);
    } catch (e) {
      console.warn("Failed to mark all as read", e);
    }
  };

  const handleDismiss = async (notif: StudentNotificationItem, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await notificationsApi.dismissNotification(notif.id);
      setNotifications((prev) => {
        const next = prev.filter((n) => n.id !== notif.id);
        setUnreadCount(computeCombinedUnread(next, submissionRequests));
        return next;
      });
    } catch (err) {
      console.warn("Failed to dismiss notification", err);
    }
  };

  const resolveLinkedEventId = (notif: StudentNotificationItem): string | undefined =>
    notif.event_id ||
    (notif.cta_url?.includes("eventId=")
      ? new URLSearchParams(notif.cta_url.split("?")[1] || "").get("eventId") || undefined
      : undefined);

  const handleOpenNotification = async (notif: StudentNotificationItem) => {
    await handleMarkAsRead(notif);
    const linkedEventId = resolveLinkedEventId(notif);
    if ((linkedEventId || notif.cta_url?.startsWith("/student?tab=events")) && onNavigateToEvent) {
      setIsOpen(false);
      onNavigateToEvent(linkedEventId, "details");
    }
  };

  const handleCtaClick = async (notif: StudentNotificationItem, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await notificationsApi.recordClick(notif.id);
    } catch {
      // ignore
    }
    await handleMarkAsRead(notif);

    const linkedEventId = resolveLinkedEventId(notif);

    if ((linkedEventId || notif.cta_url?.startsWith("/student?tab=events")) && onNavigateToEvent) {
      setIsOpen(false);
      onNavigateToEvent(linkedEventId, "register");
    } else if (notif.cta_url) {
      if (notif.cta_url.startsWith("/")) {
        window.location.href = notif.cta_url;
      } else {
        window.open(notif.cta_url, "_blank", "noopener,noreferrer");
      }
    }
  };

  const handleSubmitRequestNow = async (req: StudentSubmissionRequestItem, e: React.MouseEvent) => {
    e.stopPropagation();
    await handleMarkRequestRead(req);
    setIsOpen(false);
    if (onNavigateToComponentSubmit) {
      onNavigateToComponentSubmit(req);
    } else {
      router.push(`/student?tab=submit&requestId=${encodeURIComponent(req.id)}`);
    }
  };

  // Deduplicate general notifications linked to a component submission request
  const generalNotifications = notifications.filter((n) => {
    if (n.cta_url?.startsWith("/student?tab=submit&requestId=")) return false;
    if (filter === "unread" && n.is_read) return false;
    return true;
  });

  const visibleSubmissionRequests = submissionRequests.filter((r) => {
    if (filter === "unread") {
      return !r.is_read && !r.is_submitted && !r.is_deadline_passed;
    }
    return true;
  });

  const hasVisibleItems =
    visibleSubmissionRequests.length > 0 || generalNotifications.length > 0;

  return (
    <div className="relative" ref={panelRef}>
      {/* Bell Button */}
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-label="Notifications"
        title="View Notifications & Submission Requests"
        className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 active:scale-95 transition-all cursor-pointer"
      >
        <Bell className="h-4 w-4" />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 flex h-4 min-w-[16px] px-1 items-center justify-center rounded-full bg-rose-500 text-[10px] font-bold text-white shadow-xs">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </button>

      {/* Flyout Notification Centre */}
      {isOpen && (
        <div className="absolute right-0 mt-2 w-[340px] sm:w-[410px] max-h-[85vh] rounded-2xl border border-slate-200 dark:border-[#292929] bg-white dark:bg-[#181818] shadow-2xl z-50 flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
          {/* Header */}
          <div className="px-4 py-3 border-b border-slate-100 dark:border-[#292929] flex items-center justify-between bg-slate-50/60 dark:bg-[#202020]/40">
            <div className="flex items-center gap-2">
              <span className="font-bold text-sm text-slate-900 dark:text-[#F5F5F5]">
                Notifications
              </span>
              {unreadCount > 0 && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 dark:bg-rose-950/70 text-rose-600 dark:text-rose-300">
                  {unreadCount} new
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={handleMarkAllAsRead}
                  className="text-[11px] font-semibold text-blue-600 dark:text-[#5DD62C] hover:underline cursor-pointer"
                >
                  Mark all read
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label="Close notifications"
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Filter Pills */}
          <div className="px-4 py-2 border-b border-slate-100 dark:border-[#292929] flex gap-2">
            <button
              type="button"
              onClick={() => setFilter("all")}
              className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                filter === "all"
                  ? "bg-slate-900 dark:bg-white text-white dark:text-slate-900"
                  : "text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              }`}
            >
              All
            </button>
            <button
              type="button"
              onClick={() => setFilter("unread")}
              className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                filter === "unread"
                  ? "bg-slate-900 dark:bg-white text-white dark:text-slate-900"
                  : "text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              }`}
            >
              Unread only ({unreadCount})
            </button>
          </div>

          {/* Notifications List */}
          <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-[#262626]">
            {loading ? (
              <div className="p-8 text-center text-xs text-slate-400">Loading notifications...</div>
            ) : !hasVisibleItems ? (
              <div className="p-10 text-center space-y-2">
                <div className="w-10 h-10 rounded-full bg-slate-100 dark:bg-[#242424] text-slate-500 dark:text-slate-400 flex items-center justify-center mx-auto">
                  <CheckCircle2 className="w-5 h-5" />
                </div>
                <p className="text-xs font-bold text-slate-800 dark:text-slate-200">
                  You&apos;re all caught up
                </p>
                <p className="text-[11px] text-slate-400">
                  {filter === "unread"
                    ? "No unread notifications right now."
                    : "No active submission requests or announcements."}
                </p>
              </div>
            ) : (
              <>
                {/* Component Submission Requests */}
                {visibleSubmissionRequests.map((req) => {
                  const isSubmitted = req.is_submitted;
                  const isExpired = req.is_deadline_passed && !isSubmitted;
                  const isUnreadPending = !req.is_read && !isSubmitted;

                  return (
                    <div
                      key={`req_${req.id}`}
                      onClick={() => handleMarkRequestRead(req)}
                      className={`p-3.5 space-y-2 transition-colors cursor-pointer ${
                        isUnreadPending
                          ? "bg-[#FFB347]/10 dark:bg-[#5DD62C]/5"
                          : "hover:bg-slate-50 dark:hover:bg-[#202020]/40"
                      }`}
                    >
                      <div className="flex items-start gap-2.5">
                        <div className="w-8 h-8 rounded-lg bg-[#FFB347]/20 dark:bg-[#5DD62C]/15 text-[#1E2A33] dark:text-[#5DD62C] flex items-center justify-center shrink-0 mt-0.5">
                          <ComponentIcon slug={req.component_slug} className="w-4 h-4" />
                        </div>
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex items-center justify-between gap-1.5 flex-wrap">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-[#A3A3A3]">
                              {req.component_name}
                            </span>
                            {isSubmitted ? (
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[9px] font-bold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-[#5DD62C]">
                                <CheckCircle2 className="w-2.5 h-2.5" />
                                Submitted
                              </span>
                            ) : isExpired ? (
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[9px] font-bold bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300">
                                <Clock className="w-2.5 h-2.5" />
                                Deadline Passed
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[9px] font-bold bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300">
                                {isUnreadPending && (
                                  <span className="h-1.5 w-1.5 rounded-full bg-[#FFB347] dark:bg-[#5DD62C]" />
                                )}
                                Pending
                              </span>
                            )}
                          </div>

                          <h4 className="text-xs font-bold text-slate-900 dark:text-[#F5F5F5] leading-snug">
                            {req.title}
                          </h4>
                          <p className="text-[11px] text-slate-600 dark:text-[#A3A3A3] leading-relaxed">
                            {req.message}
                          </p>

                          <div className="text-[10px] text-slate-500 dark:text-slate-400 space-y-0.5 pt-0.5">
                            <p>
                              Academic Semester:{" "}
                              <strong className="text-slate-800 dark:text-slate-200">
                                {req.semester_display_name}
                              </strong>
                            </p>
                            <p className="inline-flex items-center gap-1">
                              <Calendar className="w-3 h-3 text-slate-400" />
                              <span>
                                Deadline:{" "}
                                <strong
                                  className={
                                    isExpired
                                      ? "text-rose-600 dark:text-rose-400"
                                      : "text-slate-800 dark:text-slate-200"
                                  }
                                >
                                  {req.deadline_ist}
                                </strong>
                              </span>
                            </p>
                          </div>

                          {!isSubmitted && req.submission_disabled_reason && (
                            <p className="inline-flex items-center gap-1 text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                              <Lock className="w-2.5 h-2.5 shrink-0" />
                              <span>{req.submission_disabled_reason}</span>
                            </p>
                          )}

                          <div className="pt-1 flex justify-end">
                            {isSubmitted ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-[#5DD62C] text-[10px] font-bold">
                                <CheckCircle2 className="w-3 h-3" />
                                Submitted
                              </span>
                            ) : (
                              <button
                                type="button"
                                disabled={!req.can_submit}
                                onClick={(e) => handleSubmitRequestNow(req, e)}
                                className={`inline-flex items-center gap-1 px-3 py-1 rounded-lg text-[10px] font-bold transition-colors ${
                                  req.can_submit
                                    ? "bg-[#FFB347] hover:bg-[#FFA21A] text-[#1E2A33] dark:bg-[#5DD62C] dark:hover:bg-[#4cb824] dark:text-black cursor-pointer"
                                    : "bg-slate-200 dark:bg-[#262626] text-slate-500 dark:text-slate-400 cursor-not-allowed opacity-70"
                                }`}
                              >
                                <span>Submit Now</span>
                                <ArrowRight className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}

                {/* Existing General / Event Notifications */}
                {generalNotifications.map((notif) => {
                  const isUrgent = notif.priority === "urgent";
                  const isImportant = notif.priority === "important";
                  const isExpanded = expandedId === notif.id;

                  return (
                    <div
                      key={notif.id}
                      onClick={() => handleOpenNotification(notif)}
                      className={`p-3.5 space-y-2 transition-colors cursor-pointer ${
                        !notif.is_read
                          ? "bg-blue-50/40 dark:bg-[#1a2333]/40"
                          : "hover:bg-slate-50 dark:hover:bg-[#202020]/40"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider ${
                              isUrgent
                                ? "bg-rose-100 dark:bg-rose-950/80 text-rose-600 dark:text-rose-300"
                                : isImportant
                                ? "bg-amber-100 dark:bg-amber-950/80 text-amber-700 dark:text-amber-300"
                                : "bg-blue-100 dark:bg-blue-950/80 text-blue-700 dark:text-blue-300"
                            }`}
                          >
                            {notif.priority}
                          </span>
                          <span className="text-[10px] font-semibold text-slate-400 uppercase">
                            {notif.category?.replace("_", " ")}
                          </span>
                          {!notif.is_read && (
                            <span className="h-1.5 w-1.5 rounded-full bg-blue-600 dark:bg-[#5DD62C]" />
                          )}
                        </div>

                        <div className="flex items-center gap-1">
                          <span className="text-[10px] text-slate-400">
                            {notif.published_at || notif.created_at
                              ? new Date(notif.published_at || notif.created_at!).toLocaleDateString(
                                  [],
                                  { month: "short", day: "numeric" }
                                )
                              : "Today"}
                          </span>
                          {notif.can_dismiss && (
                            <button
                              type="button"
                              onClick={(e) => handleDismiss(notif, e)}
                              aria-label="Dismiss notification"
                              className="p-1 rounded text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                              title="Dismiss notification"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </div>

                      {notif.image_url && (
                        <div className="w-full h-24 rounded-xl overflow-hidden bg-slate-100 dark:bg-[#222]">
                          <img
                            src={resolveEventAssetUrl(notif.image_url, getStoredToken())}
                            alt={notif.title}
                            className="w-full h-full object-cover"
                            referrerPolicy="no-referrer"
                          />
                        </div>
                      )}

                      <div>
                        <h4 className="text-xs font-bold text-slate-900 dark:text-[#F5F5F5] leading-snug">
                          {notif.title}
                        </h4>
                        <p className="text-[11px] text-slate-600 dark:text-[#A3A3A3] mt-0.5 leading-relaxed">
                          {notif.short_message}
                        </p>
                      </div>

                      {isExpanded && notif.detailed_message && (
                        <div className="p-2.5 rounded-xl bg-slate-100/70 dark:bg-[#222] text-[11px] text-slate-700 dark:text-slate-300 whitespace-pre-line border border-slate-200/60 dark:border-[#333]">
                          {notif.detailed_message}
                        </div>
                      )}

                      <div className="flex items-center justify-between pt-1 text-[11px]">
                        {notif.detailed_message ? (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setExpandedId(isExpanded ? null : notif.id);
                            }}
                            className="text-blue-600 dark:text-[#5DD62C] font-semibold hover:underline cursor-pointer"
                          >
                            {isExpanded ? "Show less" : "Read details"}
                          </button>
                        ) : (
                          <div />
                        )}

                        <div className="flex items-center gap-2">
                          {notif.attachment_url && (
                            <a
                              href={resolveEventAssetUrl(
                                notif.attachment_url,
                                getStoredToken(),
                                true
                              )}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={(e) => e.stopPropagation()}
                              className="text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 inline-flex items-center gap-1"
                            >
                              <Paperclip className="w-3 h-3" />
                              <span>File</span>
                            </a>
                          )}

                          {notif.cta_label && (
                            <button
                              type="button"
                              onClick={(e) => handleCtaClick(notif, e)}
                              className="px-2.5 py-1 rounded-lg bg-blue-600 dark:bg-[#5DD62C] hover:opacity-90 text-white dark:text-black font-bold text-[10px] shadow-2xs cursor-pointer"
                            >
                              {notif.cta_label}
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
