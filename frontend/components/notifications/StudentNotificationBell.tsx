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
    const prevNotifications = notifications;
    const prevUnread = unreadCount;
    const now = new Date().toISOString();
    const nextNotifications = prevNotifications.map((n) =>
      n.id === notif.id ? { ...n, is_read: true, read_at: now } : n
    );
    setNotifications(nextNotifications);
    setUnreadCount(computeCombinedUnread(nextNotifications, submissionRequests));
    try {
      await notificationsApi.markAsRead(notif.id);
    } catch (e) {
      setNotifications(prevNotifications);
      setUnreadCount(prevUnread);
      console.warn("Failed to mark notification as read", e);
    }
  };

  const handleMarkRequestRead = async (req: StudentSubmissionRequestItem) => {
    if (req.is_read) return;
    const prevRequests = submissionRequests;
    const prevUnread = unreadCount;
    const now = new Date().toISOString();
    const nextRequests = prevRequests.map((r) =>
      r.id === req.id ? { ...r, is_read: true, read_at: now } : r
    );
    setSubmissionRequests(nextRequests);
    setUnreadCount(computeCombinedUnread(notifications, nextRequests));
    try {
      await componentRequestsApi.markRequestRead(req.id);
    } catch (e) {
      setSubmissionRequests(prevRequests);
      setUnreadCount(prevUnread);
      console.warn("Failed to mark request notification as read", e);
    }
  };

  const handleMarkAllAsRead = async () => {
    const prevNotifications = notifications;
    const prevRequests = submissionRequests;
    const prevUnread = unreadCount;
    const unreadReqs = prevRequests.filter((r) => !r.is_read);
    const now = new Date().toISOString();
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true, read_at: now })));
    setSubmissionRequests((prev) => prev.map((r) => ({ ...r, is_read: true, read_at: now })));
    setUnreadCount(0);
    try {
      await notificationsApi.markAllAsRead();
      if (unreadReqs.length > 0) {
        await Promise.allSettled(unreadReqs.map((r) => componentRequestsApi.markRequestRead(r.id)));
      }
    } catch (e) {
      setNotifications(prevNotifications);
      setSubmissionRequests(prevRequests);
      setUnreadCount(prevUnread);
      console.warn("Failed to mark all as read", e);
    }
  };

  const handleDismiss = async (notif: StudentNotificationItem, e: React.MouseEvent) => {
    e.stopPropagation();
    const prevNotifications = notifications;
    const prevUnread = unreadCount;
    const nextNotifications = prevNotifications.filter((n) => n.id !== notif.id);
    setNotifications(nextNotifications);
    setUnreadCount(computeCombinedUnread(nextNotifications, submissionRequests));
    try {
      await notificationsApi.dismissNotification(notif.id);
    } catch (err) {
      setNotifications(prevNotifications);
      setUnreadCount(prevUnread);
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
        className="relative flex h-7 w-7 min-[360px]:h-8 min-[360px]:w-8 min-[400px]:h-9 min-[400px]:w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 dark:border-[#2e2e2e] bg-slate-50 dark:bg-[#202020] text-slate-700 dark:text-[#F8F8F8] hover:bg-slate-100 dark:hover:bg-[#282828] active:scale-95 transition-all cursor-pointer"
      >
        <Bell className="h-3.5 w-3.5 min-[360px]:h-4 min-[360px]:w-4" />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 flex h-4 min-w-[16px] px-1 items-center justify-center rounded-full bg-rose-500 text-[10px] font-bold text-white shadow-2xs">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </button>

      {/* Flyout Notification Centre */}
      {isOpen && (
        <div className="fixed inset-x-3 top-16 sm:inset-x-auto sm:absolute sm:right-0 sm:top-auto sm:mt-2 sm:w-[410px] max-h-[82vh] rounded-2xl border border-slate-200 dark:border-[#2e2e2e] bg-white dark:bg-[#181818] shadow-xl z-50 flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
          {/* Header */}
          <div className="px-4 py-3.5 border-b border-slate-100 dark:border-[#292929] flex items-center justify-between bg-slate-50/60 dark:bg-[#202020]/50">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-sm text-slate-900 dark:text-[#F8F8F8]">
                Notifications
              </span>
              {unreadCount > 0 && (
                <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-rose-100 dark:bg-rose-950/70 text-rose-700 dark:text-rose-300">
                  {unreadCount} new
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={handleMarkAllAsRead}
                  className="text-xs font-medium text-[#337418] dark:text-[#5DD62C] hover:underline cursor-pointer"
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
          <div className="px-4 py-2.5 border-b border-slate-100 dark:border-[#292929] flex gap-2">
            <button
              type="button"
              onClick={() => setFilter("all")}
              className={`px-3 py-1 rounded-lg text-xs font-medium transition-all cursor-pointer ${filter === "all"
                ? "bg-[#337418] text-white dark:bg-[#5DD62C] dark:text-[#0F0F0F] font-semibold"
                : "text-slate-600 dark:text-[#A3A3A3] hover:bg-slate-100 dark:hover:bg-[#242424]"
                }`}
            >
              All
            </button>
            <button
              type="button"
              onClick={() => setFilter("unread")}
              className={`px-3 py-1 rounded-lg text-xs font-medium transition-all cursor-pointer ${filter === "unread"
                ? "bg-[#337418] text-white dark:bg-[#5DD62C] dark:text-[#0F0F0F] font-semibold"
                : "text-slate-600 dark:text-[#A3A3A3] hover:bg-slate-100 dark:hover:bg-[#242424]"
                }`}
            >
              Unread ({unreadCount})
            </button>
          </div>

          {/* Notifications List */}
          <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-[#262626]">
            {loading ? (
              <div className="p-8 text-center text-[13px] text-slate-400">Loading notifications...</div>
            ) : !hasVisibleItems ? (
              <div className="p-10 text-center space-y-2">
                <div className="w-10 h-10 rounded-full bg-slate-100 dark:bg-[#242424] text-slate-500 dark:text-slate-400 flex items-center justify-center mx-auto">
                  <CheckCircle2 className="w-5 h-5" />
                </div>
                <p className="text-[13px] font-semibold text-slate-800 dark:text-slate-200">
                  You&apos;re all caught up
                </p>
                <p className="text-xs text-slate-500 dark:text-[#A3A3A3]">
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
                      className={`p-4 space-y-2 transition-colors cursor-pointer ${isUnreadPending
                        ? "bg-emerald-50/40 dark:bg-[#5DD62C]/5"
                        : "hover:bg-slate-50 dark:hover:bg-[#202020]/40"
                        }`}
                    >
                      <div className="flex items-start gap-2.5">
                        <div className="w-8 h-8 rounded-lg bg-emerald-50 dark:bg-[#5DD62C]/15 text-[#337418] dark:text-[#5DD62C] flex items-center justify-center shrink-0 mt-0.5">
                          <ComponentIcon slug={req.component_slug} className="w-4 h-4" />
                        </div>
                        <div className="min-w-0 flex-1 space-y-1.5">
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <span className="text-xs font-medium text-slate-600 dark:text-[#A3A3A3]">
                              {req.component_name}
                            </span>
                            {isSubmitted ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-[#5DD62C]">
                                <CheckCircle2 className="w-3 h-3" />
                                Submitted
                              </span>
                            ) : isExpired ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300">
                                <Clock className="w-3 h-3" />
                                Deadline Passed
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300">
                                {isUnreadPending && (
                                  <span className="h-1.5 w-1.5 rounded-full bg-[#337418] dark:bg-[#5DD62C]" />
                                )}
                                Pending
                              </span>
                            )}
                          </div>

                          <h4 className="text-[13px] font-semibold text-slate-900 dark:text-[#F8F8F8] leading-snug">
                            {req.title}
                          </h4>
                          <p className="text-xs text-slate-600 dark:text-[#B0B0B0] leading-relaxed">
                            {req.message}
                          </p>

                          <div className="text-xs text-slate-500 dark:text-slate-400 space-y-1 pt-0.5">
                            <p>
                              Semester:{" "}
                              <strong className="font-medium text-slate-800 dark:text-slate-200">
                                {req.semester_display_name}
                              </strong>
                            </p>
                            <p className="inline-flex items-center gap-1.5">
                              <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              <span>
                                Deadline:{" "}
                                <strong
                                  className={`font-medium ${
                                    isExpired
                                      ? "text-rose-600 dark:text-rose-400"
                                      : "text-slate-800 dark:text-slate-200"
                                  }`}
                                >
                                  {req.deadline_ist}
                                </strong>
                              </span>
                            </p>
                          </div>

                          {!isSubmitted && req.submission_disabled_reason && (
                            <p className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700 dark:text-amber-300">
                              <Lock className="w-3 h-3 shrink-0" />
                              <span>{req.submission_disabled_reason}</span>
                            </p>
                          )}

                          <div className="pt-1 flex justify-end">
                            {isSubmitted ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-[#5DD62C] text-xs font-medium">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Submitted
                              </span>
                            ) : (
                              <button
                                type="button"
                                disabled={!req.can_submit}
                                onClick={(e) => handleSubmitRequestNow(req, e)}
                                className={`inline-flex items-center gap-1.5 px-3 h-8 rounded-lg text-xs font-semibold transition-colors ${req.can_submit
                                  ? "bg-[#337418] hover:bg-[#295f13] text-white dark:bg-[#5DD62C] dark:hover:bg-[#4cb824] dark:text-[#0F0F0F] cursor-pointer"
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
                      className={`p-4 space-y-2 transition-colors cursor-pointer ${!notif.is_read
                        ? "bg-emerald-50/30 dark:bg-[#1b241c]/40"
                        : "hover:bg-slate-50 dark:hover:bg-[#202020]/40"
                        }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[11px] font-medium capitalize ${isUrgent
                              ? "bg-rose-100 dark:bg-rose-950/80 text-rose-700 dark:text-rose-300"
                              : isImportant
                                ? "bg-amber-100 dark:bg-amber-950/80 text-amber-800 dark:text-amber-300"
                                : "bg-slate-100 dark:bg-[#262626] text-slate-700 dark:text-slate-300"
                              }`}
                          >
                            {notif.priority}
                          </span>
                          <span className="text-xs font-medium text-slate-500 dark:text-[#A3A3A3] capitalize">
                            {notif.category?.replace("_", " ")}
                          </span>
                          {!notif.is_read && (
                            <span className="h-1.5 w-1.5 rounded-full bg-[#337418] dark:bg-[#5DD62C]" />
                          )}
                        </div>

                        <div className="flex items-center gap-1.5">
                          <span className="text-xs text-slate-400">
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
                              <X className="w-3.5 h-3.5" />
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
                        <h4 className="text-[13px] font-semibold text-slate-900 dark:text-[#F8F8F8] leading-snug">
                          {notif.title}
                        </h4>
                        <p className="text-xs text-slate-600 dark:text-[#B0B0B0] mt-1 leading-relaxed">
                          {notif.short_message}
                        </p>
                      </div>

                      {isExpanded && notif.detailed_message && (
                        <div className="p-3 rounded-xl bg-slate-100/70 dark:bg-[#222] text-xs text-slate-700 dark:text-slate-300 whitespace-pre-line border border-slate-200/60 dark:border-[#333] leading-relaxed">
                          {notif.detailed_message}
                        </div>
                      )}

                      <div className="flex items-center justify-between pt-1 text-xs">
                        {notif.detailed_message ? (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setExpandedId(isExpanded ? null : notif.id);
                            }}
                            className="text-[#337418] dark:text-[#5DD62C] font-medium hover:underline cursor-pointer"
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
                              <Paperclip className="w-3.5 h-3.5" />
                              <span>File</span>
                            </a>
                          )}

                          {notif.cta_label && (
                            <button
                              type="button"
                              onClick={(e) => handleCtaClick(notif, e)}
                              className="px-3 h-8 rounded-lg bg-[#337418] hover:bg-[#295f13] dark:bg-[#5DD62C] dark:hover:bg-[#4ec224] text-white dark:text-[#0F0F0F] font-semibold text-xs shadow-2xs cursor-pointer"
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
