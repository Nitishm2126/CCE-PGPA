"use client";

import React, { useEffect, useState, useCallback, useMemo } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth-context";
import { api } from "@/lib/api-client";
import { StudentDetailResponse } from "@/types/auth";
import {
  PGPAComponentResponse,
  AchievementResponse,
  AchievementCreate,
  SemesterResponse,
} from "@/types/achievement";

import { StudentHeader } from "@/components/student/StudentHeader";
import { StudentDrawer } from "@/components/student/StudentDrawer";
import { RecentActivitySection } from "@/components/student/RecentActivitySection";
import { PGPAComponentsSection } from "@/components/student/PGPAComponentsSection";
import { StudentDesktopNav, StudentBottomNav } from "@/components/student/BottomNavigation";
import { DesignationBadge } from "@/components/DesignationBadge";
import { ManualPointsSection } from "@/components/student/ManualPointsSection";
import { AppleLoadingScreen } from "@/components/shared/AppleLoadingScreen";
import { FineWorksFooter } from "@/components/shared/FineWorksFooter";
import { StudentRequestAlertPanel } from "@/components/component-requests/StudentRequestAlertPanel";
import { componentRequestsApi } from "@/lib/component-requests-api";
import { StudentSubmissionRequestItem } from "@/types/component-requests";

const ProgressAnalyticsSection = dynamic(
  () => import("@/components/student/ProgressAnalyticsSection").then((m) => m.ProgressAnalyticsSection),
  { ssr: false }
);
const StudentProfileSection = dynamic(
  () => import("@/components/student/StudentProfileSection").then((m) => m.StudentProfileSection),
  { ssr: false }
);
const SubmitAchievementModal = dynamic(
  () => import("@/components/student/SubmitAchievementModal").then((m) => m.SubmitAchievementModal),
  { ssr: false }
);
const SubmitAchievementFormContent = dynamic(
  () => import("@/components/student/SubmitAchievementModal").then((m) => m.SubmitAchievementFormContent),
  { ssr: false }
);
const EditAchievementModal = dynamic(
  () => import("@/components/student/EditAchievementModal").then((m) => m.EditAchievementModal),
  { ssr: false }
);
const DeleteAchievementModal = dynamic(
  () => import("@/components/student/DeleteAchievementModal").then((m) => m.DeleteAchievementModal),
  { ssr: false }
);
const MessageDrawerModal = dynamic(
  () => import("@/components/messages/MessageDrawerModal").then((m) => m.MessageDrawerModal),
  { ssr: false }
);
const MessagesHubView = dynamic(
  () => import("@/components/messages/MessagesHubView").then((m) => m.MessagesHubView),
  { ssr: false }
);
const PGPAPerformanceTracker = dynamic(
  () => import("@/components/student/PGPAPerformanceTracker").then((m) => m.PGPAPerformanceTracker),
  { ssr: false }
);
const SettingsModal = dynamic(
  () => import("@/components/shared/SettingsModal").then((m) => m.SettingsModal),
  { ssr: false }
);
const StudentEventsSection = dynamic(
  () => import("@/components/events/StudentEventsSection").then((m) => m.StudentEventsSection),
  { ssr: false }
);
const StudentNotificationPopup = dynamic(
  () => import("@/components/notifications/StudentNotificationPopup").then((m) => m.StudentNotificationPopup),
  { ssr: false }
);

export default function StudentDashboardPage() {
  const router = useRouter();
  const { user, token, logout, isLoading: authLoading, isLoggingOut } = useAuth();

  // Navigation tab state - Initial landing page is "submit" (Submit Activity)
  const [activeTab, setActiveTab] = useState<string>("submit");
  const [deepLinkedEventId, setDeepLinkedEventId] = useState<string | null>(null);
  const [deepLinkedEventAction, setDeepLinkedEventAction] = useState<"details" | "register" | null>(null);
  const [deepLinkedRequestId, setDeepLinkedRequestId] = useState<string | null>(null);
  const [activeSubmissionRequest, setActiveSubmissionRequest] = useState<StudentSubmissionRequestItem | null>(null);
  const [submissionRequests, setSubmissionRequests] = useState<StudentSubmissionRequestItem[]>([]);
  const [notifRefreshKey, setNotifRefreshKey] = useState<number>(0);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const tabParam = params.get("tab");
    const eventIdParam = params.get("eventId");
    const requestIdParam = params.get("requestId");
    if (tabParam) {
      setActiveTab(tabParam);
    } else if (requestIdParam) {
      setActiveTab("submit");
    } else if (eventIdParam) {
      setActiveTab("events");
    }
    if (eventIdParam) {
      setDeepLinkedEventId(eventIdParam);
    }
    if (requestIdParam) {
      setDeepLinkedRequestId(requestIdParam);
    }
  }, []);

  // Data states
  const [studentData, setStudentData] = useState<StudentDetailResponse | null>(null);
  const [components, setComponents] = useState<PGPAComponentResponse[]>([]);
  const [achievements, setAchievements] = useState<AchievementResponse[]>([]);
  const [semesters, setSemesters] = useState<SemesterResponse[]>([]);
  const [selectedCatalogueSemesterId, setSelectedCatalogueSemesterId] = useState<string>("");

  // Loading states
  const [isLoadingProfile, setIsLoadingProfile] = useState<boolean>(true);
  const [isLoadingComponents, setIsLoadingComponents] = useState<boolean>(true);
  const [isLoadingAchievements, setIsLoadingAchievements] = useState<boolean>(true);

  // Error states
  const [profileError, setProfileError] = useState<string | null>(null);
  const [componentsError, setComponentsError] = useState<string | null>(null);
  const [achievementsError, setAchievementsError] = useState<string | null>(null);

  // Interactive UI states
  const [isDrawerOpen, setIsDrawerOpen] = useState<boolean>(false);
  const [isSubmitModalOpen, setIsSubmitModalOpen] = useState<boolean>(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState<boolean>(false);
  const [preselectedComponentId, setPreselectedComponentId] = useState<string | null>(null);
  const [submittingReviewId, setSubmittingReviewId] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Edit and Delete Modals state
  const [editingAchievement, setEditingAchievement] = useState<AchievementResponse | null>(null);
  const [deletingAchievement, setDeletingAchievement] = useState<AchievementResponse | null>(null);

  // Messages & Remarks state
  const [unreadMessagesCount, setUnreadMessagesCount] = useState<number>(0);
  const [unreadCountsByAchievement, setUnreadCountsByAchievement] = useState<Record<string, number>>({});
  const [activeAchievementForMessages, setActiveAchievementForMessages] = useState<AchievementResponse | null>(null);
  const [isMessageDrawerOpen, setIsMessageDrawerOpen] = useState<boolean>(false);

  // Authentication & Role Guard
  useEffect(() => {
    if (!authLoading && !user && !isLoggingOut) {
      router.replace("/login/student");
      return;
    }
    if (!authLoading && user && user.role !== "student") {
      router.replace("/login/student");
      return;
    }
    if (!authLoading && user && user.must_change_password) {
      router.replace("/change-password");
      return;
    }
  }, [user, authLoading, isLoggingOut, router]);

  // Data loading callbacks
  const loadProfile = useCallback(async () => {
    if (!token) return;
    try {
      setIsLoadingProfile(true);
      setProfileError(null);
      const data = await api.getStudentDetail(token);
      setStudentData(data);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to load student profile.";
      setProfileError(msg);
    } finally {
      setIsLoadingProfile(false);
    }
  }, [token]);

  const loadComponents = useCallback(async (semId?: string) => {
    if (!token) return;
    try {
      setIsLoadingComponents(true);
      setComponentsError(null);
      const targetSemId = semId !== undefined ? semId : selectedCatalogueSemesterId;
      const data = await api.getComponents({
        semesterId: targetSemId || undefined,
        token,
        forceRefresh: true,
      });
      setComponents(data);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to load PGPA components.";
      setComponentsError(msg);
    } finally {
      setIsLoadingComponents(false);
    }
  }, [token, selectedCatalogueSemesterId]);

  const handleCatalogueSemesterChange = (semId: string) => {
    setSelectedCatalogueSemesterId(semId);
    loadComponents(semId);
  };

  const loadAchievements = useCallback(async () => {
    if (!token) return;
    try {
      setIsLoadingAchievements(true);
      setAchievementsError(null);
      const data = await api.getMyAchievements(token);
      setAchievements(data);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to load achievements.";
      setAchievementsError(msg);
    } finally {
      setIsLoadingAchievements(false);
    }
  }, [token]);

  const loadUnreadCounts = useCallback(async () => {
    if (!token) return;
    try {
      const res = await api.getUnreadMessageCount(token);
      setUnreadMessagesCount(res.total_unread);
      setUnreadCountsByAchievement(res.by_achievement || {});
    } catch (err) {
      console.error("Failed to fetch unread messages count:", err);
    }
  }, [token]);

  const loadStudentSubmissionRequests = useCallback(async () => {
    if (!token) return;
    try {
      const res = await componentRequestsApi.listStudentRequests();
      setSubmissionRequests(res.requests || []);
    } catch {
      // ignore submission requests background error
    }
  }, [token]);

  // Resolve deep-linked submission request authoritatively from backend (prevents URL component/semester tampering)
  useEffect(() => {
    if (!token || !deepLinkedRequestId) return;
    let active = true;
    componentRequestsApi
      .getStudentRequest(deepLinkedRequestId, true)
      .then((req) => {
        if (!active || !req) return;
        setActiveSubmissionRequest(req);
        setPreselectedComponentId(req.component_id);
        setActiveTab("submit");
        setNotifRefreshKey((k) => k + 1);
        void loadStudentSubmissionRequests();
      })
      .catch((err) => {
        console.warn("Unable to load deep-linked submission request:", err);
      });
    return () => {
      active = false;
    };
  }, [token, deepLinkedRequestId, loadStudentSubmissionRequests]);

  // Initial data hydration
  useEffect(() => {
    let ignore = false;
    if (!token) return;

    const fetchAllData = async () => {
      try {
        const [profileRes, compRes, achRes, unreadRes, semsRes, reqRes] = await Promise.allSettled([
          api.getStudentDetail(token),
          api.getComponents({ token }),
          api.getMyAchievements(token),
          api.getUnreadMessageCount(token),
          api.studentGetSemesters(token),
          componentRequestsApi.listStudentRequests(),
        ]);

        if (ignore) return;

        if (reqRes.status === "fulfilled" && reqRes.value?.requests) {
          setSubmissionRequests(reqRes.value.requests);
        }

        if (semsRes.status === "fulfilled") {
          const sems = (semsRes.value || []).filter((s) => s.is_enabled !== false);
          setSemesters(sems);
          // Prioritize admin-controlled default semester
          const defaultSem = sems.find((s) => s.is_default);
          const studentSemStr = profileRes.status === "fulfilled" ? profileRes.value.profile?.semester : null;
          const matchedSem = studentSemStr
            ? sems.find(
              (s) =>
                s.display_name?.toLowerCase() === studentSemStr.toLowerCase() ||
                s.semester_number.toString() === studentSemStr.replace(/\D/g, "")
            )
            : null;
          if (defaultSem) {
            setSelectedCatalogueSemesterId(defaultSem.id);
          } else if (matchedSem) {
            setSelectedCatalogueSemesterId(matchedSem.id);
          } else if (sems.length > 0) {
            setSelectedCatalogueSemesterId(sems[0].id);
          }
        }

        if (profileRes.status === "fulfilled") {
          setStudentData(profileRes.value);
          setProfileError(null);
        } else {
          setProfileError(
            profileRes.reason instanceof Error
              ? profileRes.reason.message
              : "Failed to load student profile."
          );
        }

        if (compRes.status === "fulfilled") {
          setComponents(compRes.value);
          setComponentsError(null);
        } else {
          setComponentsError(
            compRes.reason instanceof Error
              ? compRes.reason.message
              : "Failed to load components catalogue."
          );
        }

        if (achRes.status === "fulfilled") {
          setAchievements(achRes.value);
          setAchievementsError(null);
        } else {
          setAchievementsError(
            achRes.reason instanceof Error
              ? achRes.reason.message
              : "Failed to load activity history."
          );
        }

        if (unreadRes.status === "fulfilled") {
          setUnreadMessagesCount(unreadRes.value.total_unread);
          setUnreadCountsByAchievement(unreadRes.value.by_achievement || {});
        }
      } finally {
        if (!ignore) {
          setIsLoadingProfile(false);
          setIsLoadingComponents(false);
          setIsLoadingAchievements(false);
        }
      }
    };

    fetchAllData();

    return () => {
      ignore = true;
    };
  }, [token]);

  // Toast auto-dismiss
  useEffect(() => {
    if (toastMessage) {
      const timer = setTimeout(() => setToastMessage(null), 4000);
      return () => clearTimeout(timer);
    }
  }, [toastMessage]);

  // Achievement metrics calculation for balanced Progress Summary
  const achievementMetrics = useMemo(() => {
    let approved = 0;
    let pending = 0;
    let rejected = 0;
    let draft = 0;

    achievements.forEach((a) => {
      if (a.status === "approved") approved++;
      else if (a.status === "pending") pending++;
      else if (a.status === "rejected") rejected++;
      else if (a.status === "draft") draft++;
    });

    return {
      total: achievements.length,
      approved,
      pending,
      rejected,
      draft,
    };
  }, [achievements]);

  // Create achievement handler
  const handleCreateAchievement = async (
    data: AchievementCreate,
    evidenceFile: File | null,
    submitImmediately: boolean,
    categorizedFiles?: { file: File; category: string }[]
  ) => {
    if (!token) return;

    const created = await api.createAchievement(data, token);

    let uploadSucceeded = false;
    let uploadErrorMsg: string | null = null;

    if (categorizedFiles && categorizedFiles.length > 0) {
      const uploadedCategories: string[] = [];
      for (const item of categorizedFiles) {
        try {
          await api.uploadEvidenceFile(created.id, item.file, item.category, token);
          uploadedCategories.push(item.category);
          uploadSucceeded = true;
        } catch (uploadErr: unknown) {
          const docLabel =
            item.category === "offer_letter"
              ? "Offer Letter"
              : item.category === "completion_certificate"
              ? "Completion Certificate"
              : item.category;
          const reason = uploadErr instanceof Error ? uploadErr.message : "Upload failed";
          await loadAchievements();
          const savedNote =
            uploadedCategories.length > 0
              ? ` (${uploadedCategories.join(", ")} already saved)`
              : "";
          throw new Error(
            `Draft was saved${savedNote}, but ${docLabel} upload failed: ${reason}. Open the draft to retry uploading ${docLabel}.`
          );
        }
      }
    } else if (evidenceFile) {
      try {
        await api.uploadEvidenceFile(created.id, evidenceFile, "certificate", token);
        uploadSucceeded = true;
      } catch (uploadErr: unknown) {
        uploadErrorMsg = uploadErr instanceof Error ? uploadErr.message : "Evidence upload failed";
        console.error("Evidence upload failed:", uploadErr);
        // Do NOT delete the created draft when Drive is unavailable!
        if (submitImmediately) {
          await loadAchievements();
          throw new Error(
            `Draft was saved successfully, but Google Drive upload failed: ${uploadErrorMsg}. You can reconnect Drive or upload your file later.`
          );
        }
      }
    }

    if (submitImmediately) {
      try {
        await api.submitAchievement(created.id, token);
        if (data.submission_request_id) {
          setActiveSubmissionRequest(null);
          setDeepLinkedRequestId(null);
          if (typeof window !== "undefined") {
            const url = new URL(window.location.href);
            url.searchParams.delete("requestId");
            window.history.replaceState({}, "", url.pathname + url.search);
          }
          await loadStudentSubmissionRequests();
          setNotifRefreshKey((k) => k + 1);
          setToastMessage(
            uploadSucceeded
              ? "Achievement and evidence submitted! Request status marked as Submitted."
              : "Achievement submitted! Request status marked as Submitted."
          );
        } else {
          await loadStudentSubmissionRequests();
          setNotifRefreshKey((k) => k + 1);
          setToastMessage(
            uploadSucceeded
              ? "Achievement and evidence submitted successfully for mentor review!"
              : "Achievement submitted successfully for mentor review!"
          );
        }
      } catch (submitErr: unknown) {
        await loadAchievements();
        throw submitErr;
      }
    } else {
      if (uploadErrorMsg) {
        setToastMessage(`Achievement saved as draft. Evidence upload failed: ${uploadErrorMsg}`);
      } else if (uploadSucceeded) {
        setToastMessage("Achievement and evidence saved as draft.");
      } else {
        setToastMessage("Achievement saved as draft.");
      }
    }

    await loadAchievements();
  };

  // Edit achievement handler
  const handleSaveAchievementEdit = async (
    achievementId: string,
    updatedFields: Partial<AchievementCreate>
  ) => {
    if (!token) return;
    await api.updateAchievement(achievementId, updatedFields, token);
    setToastMessage("Achievement updated successfully.");
    await loadAchievements();
  };

  // Delete achievement handler
  const handleConfirmDeleteAchievement = async (achievementId: string) => {
    if (!token) return;
    await api.deleteAchievement(achievementId, token);
    setToastMessage("Achievement record deleted successfully.");
    await loadAchievements();
  };

  // 1-Click submit for drafts
  const handleSubmitForReview = async (achievementId: string) => {
    if (!token) return;
    try {
      setSubmittingReviewId(achievementId);
      await api.submitAchievement(achievementId, token);
      setToastMessage("Achievement submitted successfully for mentor review!");
      await loadAchievements();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to submit for review.";
      setToastMessage(msg);
    } finally {
      setSubmittingReviewId(null);
    }
  };

  const handleOpenSubmitModal = (componentId?: string | null) => {
    setActiveSubmissionRequest(null);
    setDeepLinkedRequestId(null);
    setPreselectedComponentId(componentId || null);
    setActiveTab("submit");
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const handleMarkSubmissionRequestRead = async (requestId: string) => {
    const target = submissionRequests.find((r) => r.id === requestId);
    if (target?.is_read) return;
    const prevRequests = submissionRequests;
    const now = new Date().toISOString();
    setSubmissionRequests((prev) =>
      prev.map((r) =>
        r.id === requestId ? { ...r, is_read: true, read_at: now } : r
      )
    );
    try {
      await componentRequestsApi.markRequestRead(requestId);
      setNotifRefreshKey((k) => k + 1);
    } catch {
      setSubmissionRequests(prevRequests);
    }
  };

  const handleOpenSubmissionRequest = async (req: StudentSubmissionRequestItem) => {
    void handleMarkSubmissionRequestRead(req.id);
    setActiveSubmissionRequest(req);
    setPreselectedComponentId(req.component_id);
    setActiveTab("submit");
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const handleLogout = async () => {
    await logout();
    router.replace("/login?signedOut=true");
  };

  // Global Auth loading state
  if (authLoading || !user || user.role !== "student") {
    return (
      <AppleLoadingScreen
        message="Preparing your dashboard..."
        submessage="Securing your workspace and syncing records"
        fullScreen={true}
      />
    );
  }

  // Profile fatal error state
  if (profileError && !studentData) {
    return (
      <div className="mx-auto max-w-lg p-6 my-12">
        <div className="rounded-2xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/80 dark:bg-rose-950/40 p-6 text-center">
          <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-rose-100 dark:bg-rose-900/60 text-rose-600 dark:text-rose-300 mb-3">
            <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
            </svg>
          </div>
          <h2 className="text-sm font-bold text-rose-900 dark:text-rose-200">
            Unable to load student record
          </h2>
          <p className="text-xs text-rose-700 dark:text-rose-300 mt-1">{profileError}</p>
          <div className="mt-4 flex justify-center gap-2">
            <button
              type="button"
              onClick={loadProfile}
              className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white shadow-2xs hover:bg-rose-700 active:scale-95 transition-all cursor-pointer min-h-[44px]"
            >
              Retry Connection
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="rounded-xl border border-rose-300 dark:border-rose-800 bg-white dark:bg-[#181818] px-4 py-2 text-xs font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/30 active:scale-95 transition-all cursor-pointer min-h-[44px]"
            >
              Sign Out
            </button>
          </div>
        </div>
      </div>
    );
  }

  const profile = studentData?.profile;
  const fullName = studentData?.full_name || user?.full_name || "Student";
  const firstName = fullName.split(" ")[0] || "Student";

  return (
    <div className="min-h-screen bg-[#F6F8FA] dark:bg-[#0F0F0F] flex flex-col font-sans text-slate-900 dark:text-[#F8F8F8] transition-colors">
      {/* Toast Notification Banner */}
      {toastMessage && (
        <div className="fixed top-4 right-4 z-50 max-w-sm rounded-xl bg-slate-900 dark:bg-[#181818] text-white dark:text-[#F8F8F8] px-4 py-3 shadow-lg flex items-center justify-between gap-3 text-xs sm:text-[13px] animate-in fade-in slide-in-from-top-2 border border-slate-700 dark:border-[#2e2e2e]">
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-emerald-400" />
            <span>{toastMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setToastMessage(null)}
            className="text-slate-400 hover:text-white dark:hover:text-[#F5F5F5] cursor-pointer min-h-[32px] min-w-[32px] flex items-center justify-center text-base"
          >
            &times;
          </button>
        </div>
      )}

      {/* 1. Institutional Student Header */}
      <StudentHeader
        studentData={studentData}
        fallbackName={fullName}
        onOpenMenu={() => setIsDrawerOpen(true)}
        onOpenProfile={() => setActiveTab("profile")}
        onSubmitClick={() => handleOpenSubmitModal(null)}
        onLogout={handleLogout}
        onOpenMessages={() => setActiveTab("messages")}
        onNavigateToEvents={(eventId, action) => {
          if (eventId) {
            setDeepLinkedEventId(eventId);
            setDeepLinkedEventAction(action || "details");
          }
          setActiveTab("events");
        }}
        onNavigateToComponentSubmit={handleOpenSubmissionRequest}
        unreadMessagesCount={unreadMessagesCount}
        activeTab={activeTab}
        notifRefreshKey={notifRefreshKey}
      />

      {/* In-App Notification Modal Popup for urgent & important broadcasts */}
      <StudentNotificationPopup
        onNavigateToEvent={(eventId, action) => {
          if (eventId) {
            setDeepLinkedEventId(eventId);
            setDeepLinkedEventAction(action || "register");
          }
          setActiveTab("events");
        }}
      />

      {/* 2. Slide-Over Navigation Drawer */}
      <StudentDrawer
        isOpen={isDrawerOpen}
        onClose={() => setIsDrawerOpen(false)}
        studentData={studentData}
        activeTab={activeTab}
        onSelectTab={(tab) => setActiveTab(tab)}
        onSubmitClick={() => handleOpenSubmitModal(null)}
        onLogout={handleLogout}
        unreadMessagesCount={unreadMessagesCount}
      />

      {/* 3. Main Dashboard Body Container with Harmonious Spacing, Safe-Area Clearance, and Zero Horizontal Overflow */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-[calc(6.5rem+env(safe-area-inset-bottom,0px))] md:pb-10 space-y-6 overflow-x-hidden min-w-0">
        {/* Desktop Segment Navigation (md+) */}
        <StudentDesktopNav
          activeTab={activeTab}
          onSelectTab={(tab) => setActiveTab(tab)}
          unreadMessagesCount={unreadMessagesCount}
        />

        {/* In-App Component Submission Requests Notification Panel */}
        <StudentRequestAlertPanel
          requests={submissionRequests}
          onSubmitNow={handleOpenSubmissionRequest}
          onMarkRead={handleMarkSubmissionRequestRead}
          activeRequestId={activeTab === "submit" ? activeSubmissionRequest?.id : null}
        />

        {/* TAB 0: SUBMIT ACTIVITY (Initial Landing Page & 5-Section Form) */}
        {activeTab === "submit" && (
          <div className="space-y-6">
            <SubmitAchievementFormContent
              key={
                activeSubmissionRequest
                  ? `req_${activeSubmissionRequest.id}`
                  : preselectedComponentId || "submit-form-active"
              }
              components={components}
              initialComponentId={activeSubmissionRequest?.component_id || preselectedComponentId}
              initialSemesterId={activeSubmissionRequest?.semester_id || selectedCatalogueSemesterId}
              lockedRequest={activeSubmissionRequest}
              token={token}
              onSubmit={async (data, file, immediately) => {
                await handleCreateAchievement(data, file, immediately);
                if (immediately) {
                  setActiveTab("activity");
                }
              }}
              onClose={() => {
                setActiveSubmissionRequest(null);
                setDeepLinkedRequestId(null);
                setActiveTab("dashboard");
              }}
              isModal={false}
            />
          </div>
        )}

        {/* TAB 1: DASHBOARD (Balanced Spacing & Clean Overview - NO duplicate components catalogue) */}
        {activeTab === "dashboard" && (
          <div className="space-y-6">
            {/* Student Welcome Section */}
            <div className="bg-white dark:bg-[#181818] rounded-2xl border border-slate-200/90 dark:border-[#2e2e2e] p-4 sm:p-6 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-colors">
              <div className="space-y-1 min-w-0">
                <h1 className="pgpa-h1 text-slate-900 dark:text-[#F8F8F8] truncate">
                  Welcome back, {firstName}
                </h1>
                <p className="text-[13px] sm:text-sm text-slate-500 dark:text-[#A3A3A3]">
                  {profile?.semester || "Active Semester"} &bull; PGPA Progress Overview
                </p>
              </div>

              <button
                type="button"
                onClick={() => handleOpenSubmitModal(null)}
                className="inline-flex items-center justify-center gap-2 px-4 h-10 rounded-xl bg-[#337418] hover:bg-[#295f13] active:bg-[#235210] text-white dark:bg-[#5DD62C] dark:hover:bg-[#4ec224] dark:text-[#0F0F0F] font-semibold text-sm active:scale-[0.99] transition-all cursor-pointer self-start sm:self-auto shrink-0"
              >
                <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
                </svg>
                <span>Submit Activity</span>
              </button>
            </div>

            {/* Academic Summary Strip */}
            <div className="bg-white dark:bg-[#181818] rounded-2xl border border-slate-200 dark:border-[#2e2e2e] p-4 sm:p-5 shadow-2xs transition-colors">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="bg-slate-50/80 dark:bg-[#202020] p-3.5 rounded-xl border border-slate-200/70 dark:border-[#2e2e2e]">
                  <span className="text-xs font-semibold text-slate-500 dark:text-[#A3A3A3] block">
                    Register Number
                  </span>
                  <p className="mt-1 font-mono text-sm font-bold text-slate-900 dark:text-[#F8F8F8]">
                    {profile?.register_number || "SEC25CO031"}
                  </p>
                </div>

                <div className="bg-slate-50/80 dark:bg-[#202020] p-3.5 rounded-xl border border-slate-200/70 dark:border-[#2e2e2e]">
                  <span className="text-xs font-semibold text-slate-500 dark:text-[#A3A3A3] block">
                    Class Cohort
                  </span>
                  <p className="mt-1 text-sm font-semibold text-slate-900 dark:text-[#F8F8F8]">
                    Year {profile?.year || 2} &bull; Sec {profile?.section || "A"} ({profile?.semester || "III SEM"})
                  </p>
                </div>

                <div className="bg-slate-50/80 dark:bg-[#202020] p-3.5 rounded-xl border border-slate-200/70 dark:border-[#2e2e2e]">
                  <span className="text-xs font-semibold text-slate-500 dark:text-[#A3A3A3] block">
                    Academic Batch
                  </span>
                  <p className="mt-1 text-sm font-semibold text-slate-900 dark:text-[#F8F8F8]">
                    {profile?.batch || "2025-2029"}
                  </p>
                </div>

                <div className="bg-slate-50/80 dark:bg-[#202020] p-3.5 rounded-xl border border-slate-200/70 dark:border-[#2e2e2e]">
                  <span className="text-xs font-semibold text-slate-500 dark:text-[#A3A3A3] block">
                    Assigned Mentor
                  </span>
                  <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                    <p className="text-sm font-bold text-slate-900 dark:text-[#F8F8F8]">
                      {studentData?.assigned_mentor?.full_name || (studentData as any)?.mentor_name || profile?.original_mentor_name || "Assigned Faculty"}
                    </p>
                    <DesignationBadge designation="Torch Bearer" size="sm" />
                  </div>
                </div>
              </div>
            </div>

            {/* Interactive PGPA Performance Tracker (Pure SVG Points Time-Series & 5 Target Cards) */}
            <PGPAPerformanceTracker
              token={token}
              achievements={achievements}
              visibleComponents={components}
              onNavigateComponents={() => setActiveTab("components")}
              onSubmitActivity={() => handleOpenSubmitModal(null)}
            />

            {/* Mentor Manual Component Points Section */}
            <ManualPointsSection token={token} />

            {/* Balanced PGPA Progress Summary Metrics Card */}
            <div className="bg-white dark:bg-[#181818] rounded-2xl border border-slate-200 dark:border-[#2e2e2e] p-5 sm:p-6 shadow-2xs transition-colors">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-[#292929]">
                <div>
                  <h2 className="pgpa-h2 text-slate-900 dark:text-[#F8F8F8]">
                    Submission Summary
                  </h2>
                  <p className="pgpa-label text-slate-500 dark:text-[#A3A3A3] mt-0.5">
                    Live verification breakdown across PGPA components
                  </p>
                </div>

                {/* Direct CTA to dedicated Components Page */}
                <button
                  type="button"
                  onClick={() => setActiveTab("components")}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-[#337418]/60 bg-slate-50 dark:bg-[#337418]/25 hover:bg-slate-100 dark:hover:bg-[#337418]/40 text-slate-800 dark:text-[#5DD62C] font-semibold text-xs transition-colors cursor-pointer min-h-[38px]"
                >
                  <span>Browse 14 Components</span>
                  <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 4.5L21 12m0 0l-7.5 7.5M21 12H3" />
                  </svg>
                </button>
              </div>

              {/* Metrics Grid */}
              <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="rounded-xl bg-emerald-50/70 dark:bg-[#14261c] border border-emerald-200/80 dark:border-emerald-800/50 p-3.5">
                  <span className="text-xs font-semibold text-emerald-800 dark:text-[#5DD62C]">
                    Approved
                  </span>
                  <p className="text-2xl font-bold text-emerald-900 dark:text-[#F8F8F8] mt-1">
                    {achievementMetrics.approved}
                  </p>
                  <span className="text-xs text-emerald-700 dark:text-[#A3A3A3] mt-0.5 block">
                    Verified records
                  </span>
                </div>

                <div className="rounded-xl bg-amber-50/70 dark:bg-[#202020] border border-amber-200/70 dark:border-[#2e2e2e] p-3.5">
                  <span className="text-xs font-semibold text-amber-800 dark:text-[#FFB347]">
                    In Review
                  </span>
                  <p className="text-2xl font-bold text-slate-900 dark:text-[#F8F8F8] mt-1">
                    {achievementMetrics.pending}
                  </p>
                  <span className="text-xs text-slate-600 dark:text-[#A3A3A3] mt-0.5 block">
                    Awaiting mentor
                  </span>
                </div>

                <div className="rounded-xl bg-slate-50 dark:bg-[#202020] border border-slate-200/80 dark:border-[#2e2e2e] p-3.5">
                  <span className="text-xs font-semibold text-slate-600 dark:text-[#A3A3A3]">
                    Drafts
                  </span>
                  <p className="text-2xl font-bold text-slate-900 dark:text-[#F8F8F8] mt-1">
                    {achievementMetrics.draft}
                  </p>
                  <span className="text-xs text-slate-500 dark:text-[#A3A3A3] mt-0.5 block">
                    Saved locally
                  </span>
                </div>

                <div className="rounded-xl bg-slate-50 dark:bg-[#202020] border border-slate-200/80 dark:border-[#2e2e2e] p-3.5">
                  <span className="text-xs font-semibold text-slate-700 dark:text-[#D8D8D8]">
                    Total Tracked
                  </span>
                  <p className="text-2xl font-bold text-slate-900 dark:text-[#F8F8F8] mt-1">
                    {achievementMetrics.total}
                  </p>
                  <span className="text-xs text-slate-500 dark:text-[#A3A3A3] mt-0.5 block">
                    All components
                  </span>
                </div>
              </div>
            </div>

            {/* Recent Activity Section (Equipped with Edit, Delete, and Remarks) */}
            <RecentActivitySection
              achievements={achievements}
              isLoading={isLoadingAchievements}
              error={achievementsError}
              onRetry={loadAchievements}
              onSubmitClick={() => handleOpenSubmitModal(null)}
              onViewAll={() => setActiveTab("activity")}
              onSubmitForReview={handleSubmitForReview}
              onEditAchievement={(item) => setEditingAchievement(item)}
              onDeleteAchievement={(item) => setDeletingAchievement(item)}
              onOpenMessages={(item) => {
                setActiveAchievementForMessages(item);
                setIsMessageDrawerOpen(true);
              }}
              unreadCountsByAchievement={unreadCountsByAchievement}
              isSubmittingId={submittingReviewId}
              maxDisplay={4}
            />
          </div>
        )}

        {/* TAB 2: COMPONENTS (Dedicated Component Catalogue with all 13 components preserved) */}
        {activeTab === "components" && (
          <div className="space-y-6">
            <PGPAComponentsSection
              components={components}
              achievements={achievements}
              isLoading={isLoadingComponents}
              error={componentsError}
              onRetry={() => loadComponents()}
              onSelectComponentForSubmit={(c) => handleOpenSubmitModal(c.id)}
              studentSemester={profile?.semester}
              semesters={semesters}
              selectedSemesterId={selectedCatalogueSemesterId}
              onSemesterChange={handleCatalogueSemesterChange}
            />
          </div>
        )}

        {/* TAB 3: ACTIVITY (Full Submissions List & Review Status with Edit & Delete) */}
        {activeTab === "activity" && (
          <div className="space-y-6">
            <ManualPointsSection token={token} />

            <RecentActivitySection
              achievements={achievements}
              isLoading={isLoadingAchievements}
              error={achievementsError}
              onRetry={loadAchievements}
              onSubmitClick={() => handleOpenSubmitModal(null)}
              onSubmitForReview={handleSubmitForReview}
              onEditAchievement={(item) => setEditingAchievement(item)}
              onDeleteAchievement={(item) => setDeletingAchievement(item)}
              onOpenMessages={(item) => {
                setActiveAchievementForMessages(item);
                setIsMessageDrawerOpen(true);
              }}
              unreadCountsByAchievement={unreadCountsByAchievement}
              isSubmittingId={submittingReviewId}
              showAll={true}
            />
          </div>
        )}

        {/* TAB 4: MESSAGES & REMARKS (Dedicated Communications Hub) */}
        {activeTab === "messages" && (
          <div className="space-y-6">
            <MessagesHubView
              portalRole="student"
              initialAchievementId={activeAchievementForMessages?.id}
              onUnreadCountChanged={loadUnreadCounts}
            />
          </div>
        )}

        {/* TAB 5: PROGRESS (Real PGPA Progress Analytics) */}
        {activeTab === "progress" && (
          <div className="space-y-6">
            <PGPAPerformanceTracker
              token={token}
              achievements={achievements}
              visibleComponents={components}
              onNavigateComponents={() => setActiveTab("components")}
              onSubmitActivity={() => handleOpenSubmitModal(null)}
            />
            <ProgressAnalyticsSection
              components={components}
              achievements={achievements}
              onSubmitClick={() => handleOpenSubmitModal(null)}
            />
          </div>
        )}

        {/* TAB: CCE EVENTS & FORMS */}
        {activeTab === "events" && (
          <StudentEventsSection
            initialEventId={deepLinkedEventId}
            initialEventAction={deepLinkedEventAction}
            onConsumedInitialEventId={() => {
              setDeepLinkedEventId(null);
              setDeepLinkedEventAction(null);
            }}
          />
        )}

        {/* TAB 6: PROFILE (Student & Mentor Academic Profile) */}
        {activeTab === "profile" && (
          <div className="space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-[#292929]">
              <h2 className="text-sm font-bold text-slate-900 dark:text-[#F5F5F5]">Academic Profile &amp; Credentials</h2>
              <button
                type="button"
                onClick={() => setIsSettingsOpen(true)}
                id="btn-student-settings"
                className="rounded-lg border border-slate-200 dark:border-[#292929] bg-white dark:bg-[#181818] px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-[#F5F5F5] hover:bg-slate-50 dark:hover:bg-[#222222] hover:text-amber-600 dark:hover:text-amber-400 transition-colors cursor-pointer inline-flex items-center gap-1.5"
                title="Account Settings &amp; Email Verification"
              >
                <svg className="w-3.5 h-3.5 text-amber-500" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
                  <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                </svg>
                <span>Account Settings &amp; Email Verification</span>
              </button>
            </div>
            <StudentProfileSection
              studentData={studentData}
              onLogout={handleLogout}
              onProfileUpdated={(updated) => setStudentData(updated)}
            />
          </div>
        )}
      </main>

      {/* 4. FineWorks Minimalist Footer */}
      <FineWorksFooter className="pb-[calc(5rem+env(safe-area-inset-bottom,0px))] md:pb-6" />

      {/* 5. Mobile Fixed Bottom Navigation Bar (< md) */}
      <StudentBottomNav
        activeTab={activeTab}
        onSelectTab={(tab) => setActiveTab(tab)}
        unreadMessagesCount={unreadMessagesCount}
      />

      {/* 6. Modals Container */}
      {/* Submit Achievement Modal */}
      <SubmitAchievementModal
        isOpen={isSubmitModalOpen}
        onClose={() => {
          setIsSubmitModalOpen(false);
          setPreselectedComponentId(null);
        }}
        components={components}
        initialComponentId={preselectedComponentId}
        initialSemesterId={selectedCatalogueSemesterId}
        token={token}
        onSubmit={handleCreateAchievement}
      />

      {/* Edit Achievement Modal */}
      {editingAchievement && (
        <EditAchievementModal
          isOpen={!!editingAchievement}
          onClose={() => setEditingAchievement(null)}
          achievement={editingAchievement}
          onSave={handleSaveAchievementEdit}
          onRefreshed={loadAchievements}
        />
      )}

      {/* Delete Achievement Modal */}
      {deletingAchievement && (
        <DeleteAchievementModal
          isOpen={!!deletingAchievement}
          onClose={() => setDeletingAchievement(null)}
          achievement={deletingAchievement}
          onConfirmDelete={handleConfirmDeleteAchievement}
        />
      )}

      {/* Messages Conversation Drawer */}
      {isMessageDrawerOpen && activeAchievementForMessages && (
        <MessageDrawerModal
          isOpen={isMessageDrawerOpen}
          onClose={() => {
            setIsMessageDrawerOpen(false);
            loadUnreadCounts();
          }}
          achievement={activeAchievementForMessages}
          targetStudent={{
            id: user?.id || "",
            name: user?.full_name || "Student",
            register_number: studentData?.profile?.register_number || "",
          }}
          currentUserRole="student"
          onMessageSent={() => loadUnreadCounts()}
        />
      )}

      {/* Account Settings & Email Verification Modal */}
      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        user={user}
        token={token}
      />
    </div>
  );
}
