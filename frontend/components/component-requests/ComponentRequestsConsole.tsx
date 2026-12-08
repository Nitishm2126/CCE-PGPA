"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { api, getStoredToken } from "@/lib/api-client";
import { componentRequestsApi } from "@/lib/component-requests-api";
import { PGPAComponentResponse, SemesterResponse } from "@/types/achievement";
import {
  ComponentRequestAudienceSummary,
  ComponentSubmissionRequestDetail,
  ComponentSubmissionRequestItem,
  ComponentSubmissionRequestStatus,
} from "@/types/component-requests";
import { ComponentIcon } from "@/components/component-requests/ComponentIconBadge";
import {
  AlertTriangle,
  Archive,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Eye,
  Lock,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Send,
  Trash2,
  Users,
  X,
} from "lucide-react";

interface ComponentRequestsConsoleProps {
  userRole?: "hod" | "admin";
}

function getDefaultDeadlineLocal(): string {
  const target = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${target.getFullYear()}-${pad(target.getMonth() + 1)}-${pad(target.getDate())}T23:59`;
}

function utcIsoToIstDatetimeLocal(iso?: string | null): string {
  if (!iso) return getDefaultDeadlineLocal();
  try {
    const dt = new Date(iso);
    if (Number.isNaN(dt.getTime())) return getDefaultDeadlineLocal();
    // Convert UTC timestamp into IST (UTC+05:30)
    const istMs = dt.getTime() + (5 * 60 + 30) * 60 * 1000;
    const ist = new Date(istMs);
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${ist.getUTCFullYear()}-${pad(ist.getUTCMonth() + 1)}-${pad(ist.getUTCDate())}T${pad(ist.getUTCHours())}:${pad(ist.getUTCMinutes())}`;
  } catch {
    return getDefaultDeadlineLocal();
  }
}

function formatShortIstDate(iso?: string | null): string {
  if (!iso) return "—";
  try {
    return new Intl.DateTimeFormat("en-IN", {
      timeZone: "Asia/Kolkata",
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    }).format(new Date(iso));
  } catch {
    return String(iso);
  }
}

export const ComponentRequestsConsole: React.FC<ComponentRequestsConsoleProps> = ({
  userRole = "hod",
}) => {
  const token = getStoredToken();

  const [requests, setRequests] = useState<ComponentSubmissionRequestItem[]>([]);
  const [components, setComponents] = useState<PGPAComponentResponse[]>([]);
  const [semesters, setSemesters] = useState<SemesterResponse[]>([]);
  const [audienceSummary, setAudienceSummary] = useState<ComponentRequestAudienceSummary>({
    target_audience: "all_students",
    label: "All 61 Enrolled Students",
    recipient_count: 61,
  });

  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; message: string } | null>(null);

  // Filters
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [componentFilter, setComponentFilter] = useState<string>("all");
  const [semesterFilter, setSemesterFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");

  // Create / Edit Modal state
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [editingRequest, setEditingRequest] = useState<ComponentSubmissionRequestItem | null>(null);
  const [formComponentId, setFormComponentId] = useState<string>("");
  const [formSemesterId, setFormSemesterId] = useState<string>("");
  const [formTitle, setFormTitle] = useState<string>("");
  const [titleManuallyEdited, setTitleManuallyEdited] = useState<boolean>(false);
  const [formMessage, setFormMessage] = useState<string>("");
  const [formDeadline, setFormDeadline] = useState<string>(getDefaultDeadlineLocal);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [showPublishConfirm, setShowPublishConfirm] = useState<boolean>(false);
  const [idempotencyKey, setIdempotencyKey] = useState<string>("");

  // Confirmation Dialog State (Publish / Close / Archive / Delete)
  const [confirmAction, setConfirmAction] = useState<{
    type: "publish" | "close" | "archive" | "delete";
    item: ComponentSubmissionRequestItem;
  } | null>(null);
  const [isActionRunning, setIsActionRunning] = useState<boolean>(false);
  const [toastNotification, setToastNotification] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  // Request Detail & Student Progress Modal
  const [detailRequest, setDetailRequest] = useState<ComponentSubmissionRequestDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState<boolean>(false);
  const [detailFilter, setDetailFilter] = useState<"all" | "pending" | "submitted">("all");
  const [detailSearch, setDetailSearch] = useState<string>("");
  const [expandedCardIds, setExpandedCardIds] = useState<Record<string, boolean>>({});

  const toggleCardDetails = (id: string) => {
    setExpandedCardIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const loadRequests = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await componentRequestsApi.listRequests({
        status: statusFilter,
        component_id: componentFilter,
        semester_id: semesterFilter,
        search: searchQuery || undefined,
      });
      setRequests(res.requests || []);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to load component submission requests.");
    } finally {
      setLoading(false);
    }
  }, [statusFilter, componentFilter, semesterFilter, searchQuery]);

  useEffect(() => {
    let active = true;
    Promise.allSettled([
      api.getComponents({ token }),
      api.getSemesters(token),
      componentRequestsApi.getAudienceSummary(),
    ]).then(([compRes, semRes, audRes]) => {
      if (!active) return;
      if (compRes.status === "fulfilled" && Array.isArray(compRes.value)) {
        setComponents(
          compRes.value.filter((c) => c.is_active !== false && c.is_visible !== false)
        );
      }
      if (semRes.status === "fulfilled" && Array.isArray(semRes.value)) {
        setSemesters(semRes.value);
      }
      if (audRes.status === "fulfilled" && audRes.value) {
        setAudienceSummary(audRes.value);
      }
    });
    return () => {
      active = false;
    };
  }, [token]);

  useEffect(() => {
    let active = true;
    componentRequestsApi
      .listRequests({
        status: statusFilter,
        component_id: componentFilter,
        semester_id: semesterFilter,
        search: searchQuery || undefined,
      })
      .then((res) => {
        if (!active) return;
        setRequests(res.requests || []);
        setError(null);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setError(
          err instanceof Error ? err.message : "Failed to load component submission requests."
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [statusFilter, componentFilter, semesterFilter, searchQuery]);

  const getSuggestedTitle = (compName?: string): string => {
    if (!compName) return "Component Submission Required";
    const shortName = compName.split("(")[0].trim();
    return `${shortName} Submission Required`;
  };

  const openCreateModal = () => {
    const defaultComp =
      components.find((c) => c.slug === "internship") || components[0];
    const defaultSem =
      semesters.find((s) => s.is_default && s.is_enabled) ||
      semesters.find((s) => s.is_enabled) ||
      semesters[0];

    setEditingRequest(null);
    setFormComponentId(defaultComp?.id || "");
    setFormSemesterId(defaultSem?.id || "");
    setFormTitle(getSuggestedTitle(defaultComp?.name));
    setTitleManuallyEdited(false);
    setFormMessage("");
    setFormDeadline(getDefaultDeadlineLocal());
    setFormError(null);
    setShowPublishConfirm(false);
    setIdempotencyKey(`csr_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`);
    setIsModalOpen(true);
  };

  const openEditModal = (req: ComponentSubmissionRequestItem) => {
    setEditingRequest(req);
    setFormComponentId(req.component_id);
    setFormSemesterId(req.semester_id);
    setFormTitle(req.title);
    setTitleManuallyEdited(true);
    setFormMessage(req.message);
    setFormDeadline(utcIsoToIstDatetimeLocal(req.deadline));
    setFormError(null);
    setShowPublishConfirm(false);
    setIsModalOpen(true);
  };

  const validateModalForm = (): boolean => {
    if (!formComponentId) {
      setFormError("Please select a PGPA Component.");
      return false;
    }
    if (!formSemesterId) {
      setFormError("Please select an Academic Semester.");
      return false;
    }
    if (!formTitle.trim()) {
      setFormError("Please enter a Notification Title.");
      return false;
    }
    if (!formMessage.trim()) {
      setFormError("Please enter a Notification Message for students.");
      return false;
    }
    if (!formDeadline) {
      setFormError("Please select a Submission Deadline date and time.");
      return false;
    }
    setFormError(null);
    return true;
  };

  const submitFormModal = async (publishImmediately: boolean) => {
    if (!validateModalForm() || isSaving) return;
    setIsSaving(true);
    setFormError(null);
    setFeedback(null);
    try {
      const deadlineWithIst =
        formDeadline.length === 16 ? `${formDeadline}:00+05:30` : `${formDeadline}+05:30`;

      if (editingRequest) {
        await componentRequestsApi.updateRequest(editingRequest.id, {
          title: formTitle.trim(),
          message: formMessage.trim(),
          deadline: deadlineWithIst,
          ...(editingRequest.status === "draft"
            ? { component_id: formComponentId, semester_id: formSemesterId }
            : {}),
        });
        if (publishImmediately && editingRequest.status === "draft") {
          await componentRequestsApi.publishRequest(editingRequest.id);
          setFeedback({
            type: "success",
            message: `Published "${formTitle.trim()}" and notified all ${audienceSummary.recipient_count} students.`,
          });
        } else {
          setFeedback({
            type: "success",
            message: `Updated submission request "${formTitle.trim()}".`,
          });
        }
      } else {
        await componentRequestsApi.createRequest({
          component_id: formComponentId,
          semester_id: formSemesterId,
          title: formTitle.trim(),
          message: formMessage.trim(),
          deadline: deadlineWithIst,
          publish_immediately: publishImmediately,
          idempotency_key: idempotencyKey,
        });
        setFeedback({
          type: "success",
          message: publishImmediately
            ? `Published "${formTitle.trim()}" to all ${audienceSummary.recipient_count} students.`
            : `Saved draft request "${formTitle.trim()}".`,
        });
      }

      setShowPublishConfirm(false);
      setIsModalOpen(false);
      await loadRequests();
    } catch (err: unknown) {
      setFormError(
        err instanceof Error ? err.message : "Failed to save submission request."
      );
      setShowPublishConfirm(false);
    } finally {
      setIsSaving(false);
    }
  };

  const showToast = useCallback((type: "success" | "error", message: string) => {
    setFeedback({ type, message });
    setToastNotification({ type, message });
  }, []);

  useEffect(() => {
    if (!toastNotification) return;
    const timer = setTimeout(() => setToastNotification(null), 4500);
    return () => clearTimeout(timer);
  }, [toastNotification]);

  const executeLifecycleConfirm = async () => {
    if (!confirmAction || isActionRunning) return;
    const { type, item } = confirmAction;
    setIsActionRunning(true);
    setFeedback(null);
    try {
      if (type === "publish") {
        await componentRequestsApi.publishRequest(item.id);
        showToast(
          "success",
          `Published "${item.title}" to all ${audienceSummary.recipient_count} students.`
        );
      } else if (type === "close") {
        await componentRequestsApi.closeRequest(item.id);
        showToast(
          "success",
          `Closed request "${item.title}". Existing student submissions remain preserved.`
        );
      } else if (type === "archive") {
        await componentRequestsApi.archiveRequest(item.id);
        showToast("success", `Archived request "${item.title}".`);
      } else if (type === "delete") {
        await componentRequestsApi.deleteRequest(item.id);
        if (detailRequest?.id === item.id) {
          setDetailRequest(null);
        }
        showToast("success", "Submission request deleted successfully");
      }
      setConfirmAction(null);
      await loadRequests();
    } catch (err: unknown) {
      showToast("error", err instanceof Error ? err.message : "Action failed.");
      setConfirmAction(null);
    } finally {
      setIsActionRunning(false);
    }
  };

  const openDetailModal = async (req: ComponentSubmissionRequestItem) => {
    setLoadingDetail(true);
    setDetailFilter("all");
    setDetailSearch("");
    try {
      const full = await componentRequestsApi.getRequestDetail(req.id);
      setDetailRequest(full);
    } catch (err: unknown) {
      setFeedback({
        type: "error",
        message: err instanceof Error ? err.message : "Failed to load request progress.",
      });
    } finally {
      setLoadingDetail(false);
    }
  };

  const filteredDetailRecipients = useMemo(() => {
    if (!detailRequest?.recipients) return [];
    const q = detailSearch.trim().toLowerCase();
    return detailRequest.recipients.filter((r) => {
      const matchTab =
        detailFilter === "all" || r.submission_status === detailFilter;
      const matchQuery =
        !q ||
        r.student_name.toLowerCase().includes(q) ||
        r.register_number.toLowerCase().includes(q) ||
        (r.mentor_name || "").toLowerCase().includes(q);
      return matchTab && matchQuery;
    });
  }, [detailRequest, detailFilter, detailSearch]);

  const renderStatusPill = (status: ComponentSubmissionRequestStatus) => {
    switch (status) {
      case "active":
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-[#5DD62C] border border-emerald-200 dark:border-emerald-800/60">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 dark:bg-[#5DD62C]" />
            Active
          </span>
        );
      case "expired":
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60">
            <Clock className="w-3 h-3" />
            Expired
          </span>
        );
      case "closed":
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800/60">
            <Lock className="w-3 h-3" />
            Closed
          </span>
        );
      case "archived":
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-100 dark:bg-[#252525] text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-[#333]">
            <Archive className="w-3 h-3" />
            Archived
          </span>
        );
      case "draft":
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-100 dark:bg-[#262626] text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-[#333]">
            Draft
          </span>
        );
    }
  };

  const selectedFormComp = components.find((c) => c.id === formComponentId);
  const selectedFormSem = semesters.find((s) => s.id === formSemesterId);

  return (
    <div className="space-y-4">
      {/* Header Banner */}
      <div className="rounded-2xl border border-slate-200 dark:border-[#2e2e2e] bg-white dark:bg-[#181818] p-4 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-2xs">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="h-2 w-2 rounded-full bg-[#337418] dark:bg-[#5DD62C] shrink-0" />
            <h2 className="pgpa-h2 text-slate-900 dark:text-[#F8F8F8]">
              Component Submission Requests
            </h2>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-100 dark:bg-[#242424] text-slate-700 dark:text-[#D8D8D8] border border-slate-200 dark:border-[#333]">
              {audienceSummary.label}
            </span>
          </div>
          <p className="text-[13px] text-slate-500 dark:text-[#A3A3A3] mt-1.5 leading-relaxed">
            {userRole === "hod"
              ? "Issue submission notices and monitor student completion."
              : "Manage PGPA submission notices, deadlines, and student progress."}
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#337418] hover:bg-[#295f13] text-white dark:bg-[#5DD62C] dark:hover:bg-[#4cb824] dark:text-[#0F0F0F] font-semibold text-sm px-4 h-10 active:scale-[0.98] transition-all cursor-pointer shrink-0 w-full sm:w-auto"
        >
          <Plus className="w-4 h-4 shrink-0" />
          <span>Create Submission Request</span>
        </button>
      </div>

      {/* Filters & Search Bar */}
      <div className="rounded-2xl border border-slate-200 dark:border-[#2e2e2e] bg-white dark:bg-[#181818] p-4 shadow-2xs space-y-3">
        {/* Status Filter Pills (Horizontal swipeable on mobile) */}
        <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none pb-0.5">
          {[
            { id: "all", label: "All Requests" },
            { id: "active", label: "Active" },
            { id: "draft", label: "Drafts" },
            { id: "expired", label: "Expired" },
            { id: "closed", label: "Closed" },
            { id: "archived", label: "Archived" },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`shrink-0 px-3.5 h-9 text-[13px] font-medium rounded-xl transition-colors cursor-pointer ${
                statusFilter === tab.id
                  ? "bg-[#337418] text-white dark:bg-[#5DD62C] dark:text-[#0F0F0F] font-semibold shadow-2xs"
                  : "bg-slate-100 dark:bg-[#222222] text-slate-600 dark:text-[#A3A3A3] hover:text-slate-900 dark:hover:text-[#F8F8F8]"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Compact Responsive Search + Component/Semester Selects */}
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center">
          <div className="relative sm:col-span-5">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search title or component..."
              className="w-full h-10 pl-9 pr-3 rounded-xl border border-slate-300 dark:border-[#2e2e2e] bg-white dark:bg-[#202020] text-sm text-slate-900 dark:text-[#F8F8F8] placeholder:text-slate-400 dark:placeholder-[#808080]"
            />
          </div>

          <div className="grid grid-cols-2 sm:col-span-6 sm:grid-cols-2 gap-2.5">
            <select
              value={componentFilter}
              onChange={(e) => setComponentFilter(e.target.value)}
              aria-label="Filter by component"
              className="w-full h-10 rounded-xl border border-slate-300 dark:border-[#2e2e2e] bg-white dark:bg-[#202020] px-3 text-sm font-medium text-slate-900 dark:text-[#F8F8F8]"
            >
              <option value="all">All Components</option>
              {components.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>

            <select
              value={semesterFilter}
              onChange={(e) => setSemesterFilter(e.target.value)}
              aria-label="Filter by semester"
              className="w-full h-10 rounded-xl border border-slate-300 dark:border-[#2e2e2e] bg-white dark:bg-[#202020] px-3 text-sm font-medium text-slate-900 dark:text-[#F8F8F8]"
            >
              <option value="all">All Semesters</option>
              {semesters.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.display_name}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-1 flex justify-end">
            <button
              type="button"
              onClick={loadRequests}
              aria-label="Refresh requests"
              title="Refresh requests"
              className="h-10 w-full sm:w-10 inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-[#2e2e2e] hover:bg-slate-100 dark:hover:bg-[#242424] text-slate-600 dark:text-[#D8D8D8] text-[13px] font-medium cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
              <span className="sm:hidden">Refresh</span>
            </button>
          </div>
        </div>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`rounded-2xl border px-4 py-3 text-xs font-semibold flex items-center justify-between gap-2 ${
            feedback.type === "success"
              ? "border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/80 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300"
              : "border-rose-200 dark:border-rose-900/60 bg-rose-50/80 dark:bg-rose-950/30 text-rose-800 dark:text-rose-300"
          }`}
        >
          <span className="inline-flex items-center gap-2">
            {feedback.type === "success" ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            )}
            <span>{feedback.message}</span>
          </span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Dismiss message"
            className="p-1 opacity-70 hover:opacity-100 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Main List / Table */}
      <div className="rounded-2xl border border-slate-200 dark:border-[#292929] bg-white dark:bg-[#181818] shadow-2xs overflow-hidden">
        {loading ? (
          <div className="p-10 text-center space-y-2">
            <div className="h-7 w-7 rounded-full border-2 border-[#FFB347] dark:border-[#5DD62C] border-t-transparent animate-spin mx-auto" />
            <p className="text-xs text-slate-500 dark:text-[#A3A3A3]">
              Loading submission requests...
            </p>
          </div>
        ) : error ? (
          <div className="p-8 text-center space-y-3">
            <AlertTriangle className="w-6 h-6 text-rose-500 mx-auto" />
            <p className="text-xs font-semibold text-rose-700 dark:text-rose-300">{error}</p>
            <button
              type="button"
              onClick={loadRequests}
              className="px-3.5 py-1.5 rounded-xl bg-rose-600 text-white text-xs font-semibold cursor-pointer"
            >
              Retry
            </button>
          </div>
        ) : requests.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <div className="w-11 h-11 rounded-2xl bg-slate-100 dark:bg-[#222222] text-slate-500 dark:text-slate-400 flex items-center justify-center mx-auto">
              <Send className="w-5 h-5" />
            </div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-[#F5F5F5]">
              No Component Submission Requests Yet
            </h3>
            <p className="text-xs text-slate-500 dark:text-[#A3A3A3] max-w-sm mx-auto">
              Create a submission request to notify all enrolled students with a direct submission link and deadline tracking.
            </p>
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#FFB347] text-[#1E2A33] dark:bg-[#5DD62C] dark:text-black font-bold text-xs px-4 py-2 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Create Submission Request</span>
            </button>
          </div>
        ) : (
          <>
            {/* Desktop Table (>= md) */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-[13px] sm:text-sm">
                <thead className="bg-slate-50/80 dark:bg-[#202020] text-slate-600 dark:text-slate-300 font-semibold text-xs border-b border-slate-200 dark:border-[#2d2d2d]">
                  <tr>
                    <th className="py-3.5 px-4">Request Title</th>
                    <th className="py-3.5 px-4">Component</th>
                    <th className="py-3.5 px-4">Semester</th>
                    <th className="py-3.5 px-4">Deadline (IST)</th>
                    <th className="py-3.5 px-4 text-center">Recipients</th>
                    <th className="py-3.5 px-4">Progress</th>
                    <th className="py-3.5 px-4">Status</th>
                    <th className="py-3.5 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-[#262626]">
                  {requests.map((req) => {
                    const total = req.total_recipients || (req.status === "draft" ? 0 : audienceSummary.recipient_count);
                    const pct = total > 0 ? Math.round((req.submitted_count / total) * 100) : 0;
                    return (
                      <tr
                        key={req.id}
                        className="hover:bg-slate-50/60 dark:hover:bg-[#202020]/50 transition-colors"
                      >
                        <td className="py-3.5 px-4 max-w-[260px]">
                          <p className="font-semibold text-slate-900 dark:text-[#F8F8F8] leading-snug truncate">
                            {req.title}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-[#A3A3A3] truncate mt-1">
                            {req.message}
                          </p>
                        </td>
                        <td className="py-3.5 px-4">
                          <span className="inline-flex items-center gap-2 font-medium text-slate-800 dark:text-slate-200">
                            <span className="w-7 h-7 rounded-lg bg-slate-100 dark:bg-[#242424] flex items-center justify-center text-[#337418] dark:text-[#5DD62C] shrink-0">
                              <ComponentIcon slug={req.component_slug} className="w-3.5 h-3.5" />
                            </span>
                            <span>{req.component_name}</span>
                          </span>
                        </td>
                        <td className="py-3.5 px-4 font-medium text-slate-700 dark:text-slate-300">
                          {req.semester_display_name}
                        </td>
                        <td className="py-3.5 px-4 text-[13px] text-slate-600 dark:text-slate-300 whitespace-nowrap">
                          {formatShortIstDate(req.deadline)}
                        </td>
                        <td className="py-3.5 px-4 text-center font-mono font-semibold text-slate-800 dark:text-slate-200">
                          {req.status === "draft" ? "—" : req.total_recipients}
                        </td>
                        <td className="py-3.5 px-4 min-w-[175px]">
                          {req.status === "draft" ? (
                            <span className="text-xs text-slate-400">Not published</span>
                          ) : (
                            <div className="space-y-1.5">
                              <div className="flex items-center justify-between gap-2 text-xs font-medium">
                                <span className="text-[#337418] dark:text-[#5DD62C]">
                                  {req.submitted_count} / {req.total_recipients} Submitted
                                </span>
                                <span className="text-slate-500 dark:text-slate-400">
                                  {req.pending_count} Pending
                                </span>
                              </div>
                              <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-[#292929] overflow-hidden">
                                <div
                                  className="h-full rounded-full bg-[#337418] dark:bg-[#5DD62C] transition-all"
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                            </div>
                          )}
                        </td>
                        <td className="py-3.5 px-4">{renderStatusPill(req.effective_status)}</td>
                        <td className="py-3.5 px-4">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => openDetailModal(req)}
                              title="View progress & students"
                              aria-label={`View ${req.title}`}
                              className="p-2 rounded-lg border border-slate-200 dark:border-[#2e2e2e] hover:bg-slate-100 dark:hover:bg-[#252525] text-slate-600 dark:text-slate-300 cursor-pointer transition-colors"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>

                            {req.status !== "archived" && (
                              <button
                                type="button"
                                onClick={() => openEditModal(req)}
                                title="Edit request"
                                aria-label={`Edit ${req.title}`}
                                className="p-2 rounded-lg border border-slate-200 dark:border-[#2e2e2e] hover:bg-slate-100 dark:hover:bg-[#252525] text-slate-600 dark:text-slate-300 cursor-pointer transition-colors"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                            )}

                            {req.status === "draft" && (
                              <button
                                type="button"
                                onClick={() => setConfirmAction({ type: "publish", item: req })}
                                className="px-2.5 h-8 rounded-lg bg-[#337418] hover:bg-[#295f13] dark:bg-[#5DD62C] dark:hover:bg-[#4ec224] text-white dark:text-[#0F0F0F] text-xs font-semibold cursor-pointer transition-colors"
                              >
                                Publish
                              </button>
                            )}

                            {req.status === "active" && (
                              <button
                                type="button"
                                onClick={() => setConfirmAction({ type: "close", item: req })}
                                className="px-2.5 h-8 rounded-lg border border-amber-200 dark:border-amber-800/60 bg-amber-50/70 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300 hover:bg-amber-100 text-xs font-medium cursor-pointer transition-colors"
                              >
                                Close
                              </button>
                            )}

                            {(req.status === "active" || req.status === "closed") && (
                              <button
                                type="button"
                                onClick={() => setConfirmAction({ type: "archive", item: req })}
                                title="Archive request"
                                aria-label={`Archive ${req.title}`}
                                className="p-2 rounded-lg border border-slate-200 dark:border-[#2e2e2e] hover:bg-slate-100 dark:hover:bg-[#252525] text-slate-500 dark:text-slate-400 cursor-pointer transition-colors"
                              >
                                <Archive className="w-3.5 h-3.5" />
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => setConfirmAction({ type: "delete", item: req })}
                              title="Delete submission request"
                              aria-label={`Delete ${req.title}`}
                              className="p-2 rounded-lg border border-rose-200 dark:border-rose-900/50 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Scannable Cards (< md) */}
            <div className="md:hidden divide-y divide-slate-100 dark:divide-[#262626]">
              {requests.map((req) => {
                const total =
                  req.total_recipients ||
                  (req.status === "draft" ? 0 : audienceSummary.recipient_count);
                const pct =
                  total > 0 ? Math.round((req.submitted_count / total) * 100) : 0;
                const isExpanded = Boolean(expandedCardIds[req.id]);

                return (
                  <div key={req.id} className="p-4 space-y-3">
                    {/* Priority Row 1: Component Icon, Title, Component & Semester, Status */}
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="flex items-start gap-2.5 min-w-0 flex-1">
                        <span className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-[#242424] flex items-center justify-center text-slate-700 dark:text-[#5DD62C] shrink-0 mt-0.5">
                          <ComponentIcon slug={req.component_slug} className="w-4 h-4" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <h3 className="text-[15px] font-semibold text-slate-900 dark:text-[#F8F8F8] leading-snug line-clamp-2">
                            {req.title}
                          </h3>
                          <p className="text-xs text-slate-500 dark:text-[#A3A3A3] mt-0.5">
                            {req.component_name} &bull; {req.semester_display_name}
                          </p>
                        </div>
                      </div>
                      <div className="shrink-0 pt-0.5">{renderStatusPill(req.effective_status)}</div>
                    </div>

                    {/* Priority Row 2: Deadline & Progress */}
                    <div className="rounded-xl bg-slate-50/80 dark:bg-[#202020] border border-slate-200/70 dark:border-[#2e2e2e] p-3 space-y-2">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-[#B0B0B0]">
                          <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span>{formatShortIstDate(req.deadline)}</span>
                        </span>
                        {req.status === "draft" ? (
                          <span className="text-slate-400 italic">Not published</span>
                        ) : (
                          <span className="font-bold text-emerald-700 dark:text-[#5DD62C]">
                            {req.submitted_count}/{req.total_recipients} Submitted
                          </span>
                        )}
                      </div>
                      {req.status !== "draft" && (
                        <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-[#2d2d2d] overflow-hidden">
                          <div
                            className="h-full rounded-full bg-emerald-500 dark:bg-[#5DD62C] transition-all"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      )}
                    </div>

                    {/* Expandable Secondary Details */}
                    {isExpanded && (
                      <div className="rounded-xl border border-slate-200/80 dark:border-[#2e2e2e] bg-white dark:bg-[#141414] p-3 space-y-2 text-xs">
                        <div>
                          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-[#808080]">
                            Student Notice Message
                          </span>
                          <p className="text-slate-700 dark:text-[#D8D8D8] leading-relaxed mt-0.5">
                            {req.message}
                          </p>
                        </div>
                        {req.status !== "draft" && (
                          <div className="flex items-center justify-between text-slate-500 dark:text-[#A3A3A3] pt-1 border-t border-slate-100 dark:border-[#242424]">
                            <span>Pending Students: <strong className="text-slate-800 dark:text-[#F8F8F8]">{req.pending_count}</strong></span>
                            <span>Completion: <strong className="text-slate-800 dark:text-[#F8F8F8]">{pct}%</strong></span>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Action Controls + Expandable Toggle */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openDetailModal(req)}
                          className="inline-flex items-center gap-1 px-3 h-9 rounded-xl border border-slate-200 dark:border-[#2e2e2e] text-[13px] font-medium text-slate-700 dark:text-[#F8F8F8] cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>View</span>
                        </button>
                        {req.status !== "archived" && (
                          <button
                            type="button"
                            onClick={() => openEditModal(req)}
                            className="px-3 h-9 rounded-xl border border-slate-200 dark:border-[#2e2e2e] text-[13px] font-medium text-slate-700 dark:text-[#F8F8F8] cursor-pointer"
                          >
                            Edit
                          </button>
                        )}
                        {req.status === "draft" && (
                          <button
                            type="button"
                            onClick={() => setConfirmAction({ type: "publish", item: req })}
                            className="px-3 h-9 rounded-xl bg-[#337418] dark:bg-[#5DD62C] text-white dark:text-[#0F0F0F] text-[13px] font-semibold cursor-pointer"
                          >
                            Publish
                          </button>
                        )}
                        {req.status === "active" && (
                          <button
                            type="button"
                            onClick={() => setConfirmAction({ type: "close", item: req })}
                            className="px-3 h-9 rounded-xl border border-amber-200 dark:border-amber-800/60 bg-amber-50/70 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300 text-[13px] font-medium cursor-pointer"
                          >
                            Close
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setConfirmAction({ type: "delete", item: req })}
                          className="inline-flex items-center gap-1 px-3 h-9 rounded-xl border border-rose-200 dark:border-rose-900/50 text-[13px] font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Delete</span>
                        </button>
                        {isExpanded && (req.status === "active" || req.status === "closed") && (
                          <button
                            type="button"
                            onClick={() => setConfirmAction({ type: "archive", item: req })}
                            className="px-3 h-9 rounded-xl border border-slate-200 dark:border-[#2e2e2e] text-[13px] font-medium text-slate-600 dark:text-[#A3A3A3] cursor-pointer"
                          >
                            Archive
                          </button>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => toggleCardDetails(req.id)}
                        className="inline-flex items-center gap-1 px-2 py-1.5 min-h-[36px] text-xs font-semibold text-slate-500 dark:text-[#A3A3A3] hover:text-slate-900 dark:hover:text-[#F8F8F8] cursor-pointer"
                      >
                        <span>{isExpanded ? "Less" : "Details"}</span>
                        {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>

      {/* =================================================================== */}
      {/* CREATE / EDIT SUBMISSION REQUEST MODAL                              */}
      {/* =================================================================== */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 dark:bg-black/75 backdrop-blur-xs">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="csr-modal-title"
            className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-[#2d2d2d] bg-white dark:bg-[#181818] shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-slate-100 dark:border-[#262626] flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h3 id="csr-modal-title" className="pgpa-h3 text-slate-900 dark:text-[#F8F8F8]">
                  {editingRequest ? "Edit Submission Request" : "Create Submission Request"}
                </h3>
                <p className="text-xs sm:text-[13px] text-slate-500 dark:text-[#A3A3A3] mt-1">
                  Notify all {audienceSummary.recipient_count} enrolled students.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                aria-label="Close modal"
                className="p-2 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-[#242424] cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-sm max-h-[75vh] overflow-y-auto">
              {formError && (
                <div className="p-3 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-200 text-xs sm:text-[13px] font-medium flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-[13px] font-medium text-slate-700 dark:text-[#CFCFCF] mb-1.5">
                    PGPA Component *
                  </label>
                  <select
                    value={formComponentId}
                    disabled={Boolean(editingRequest && editingRequest.status !== "draft")}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setFormComponentId(nextId);
                      if (!titleManuallyEdited) {
                        const c = components.find((item) => item.id === nextId);
                        setFormTitle(getSuggestedTitle(c?.name));
                      }
                    }}
                    className="w-full h-10 px-3 rounded-xl border border-slate-300 dark:border-[#2e2e2e] bg-white dark:bg-[#202020] text-sm font-medium text-slate-900 dark:text-[#F8F8F8] disabled:opacity-60"
                  >
                    {components.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[13px] font-medium text-slate-700 dark:text-[#CFCFCF] mb-1.5">
                    Academic Semester *
                  </label>
                  <select
                    value={formSemesterId}
                    disabled={Boolean(editingRequest && editingRequest.status !== "draft")}
                    onChange={(e) => setFormSemesterId(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl border border-slate-300 dark:border-[#2e2e2e] bg-white dark:bg-[#202020] text-sm font-medium text-slate-900 dark:text-[#F8F8F8] disabled:opacity-60"
                  >
                    {semesters.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.display_name} {s.is_enabled ? "(Open)" : "(Closed)"}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[13px] font-medium text-slate-700 dark:text-[#CFCFCF] mb-1.5">
                  Notification Title *
                </label>
                <input
                  type="text"
                  value={formTitle}
                  onChange={(e) => {
                    setFormTitle(e.target.value);
                    setTitleManuallyEdited(true);
                  }}
                  placeholder="Internship Submission Required"
                  className="w-full h-10 px-3 rounded-xl border border-slate-300 dark:border-[#2e2e2e] bg-white dark:bg-[#202020] text-sm font-medium text-slate-900 dark:text-[#F8F8F8]"
                />
              </div>

              <div>
                <label className="block text-[13px] font-medium text-slate-700 dark:text-[#CFCFCF] mb-1.5">
                  Notification Message *
                </label>
                <textarea
                  rows={3}
                  value={formMessage}
                  onChange={(e) => setFormMessage(e.target.value)}
                  placeholder="Students who completed their internship during the semester break must submit their details and certificate."
                  className="w-full p-3 rounded-xl border border-slate-300 dark:border-[#2e2e2e] bg-white dark:bg-[#202020] text-sm text-slate-900 dark:text-[#F8F8F8] resize-none leading-relaxed"
                />
              </div>

              <div>
                <label className="block text-[13px] font-medium text-slate-700 dark:text-[#CFCFCF] mb-1.5">
                  Submission Deadline (IST) *
                </label>
                <div className="relative">
                  <Calendar className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="datetime-local"
                    value={formDeadline}
                    onChange={(e) => setFormDeadline(e.target.value)}
                    className="w-full h-10 pl-9 pr-3 rounded-xl border border-slate-300 dark:border-[#2e2e2e] bg-white dark:bg-[#202020] text-sm font-medium text-slate-900 dark:text-[#F8F8F8]"
                  />
                </div>
              </div>

              {/* Target Audience Banner */}
              <div className="p-3.5 rounded-xl border border-slate-200 dark:border-[#2d2d2d] bg-slate-50 dark:bg-[#141414] flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-emerald-50 dark:bg-[#5DD62C]/15 text-[#337418] dark:text-[#5DD62C] flex items-center justify-center shrink-0">
                    <Users className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="font-semibold text-slate-900 dark:text-[#F8F8F8] text-[13px]">
                      {audienceSummary.label}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-[#A3A3A3] mt-0.5">
                      Sent directly to enrolled student portals
                    </p>
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-white dark:bg-[#222] border border-slate-200 dark:border-[#333] font-mono text-xs font-semibold text-slate-900 dark:text-[#5DD62C]">
                  {audienceSummary.recipient_count}
                </span>
              </div>
            </div>

            {/* Footer / Publish Confirmation Step */}
            {showPublishConfirm ? (
              <div className="px-5 py-4 border-t border-amber-200 dark:border-amber-900/50 bg-amber-50/70 dark:bg-amber-950/25 space-y-3">
                <p className="text-[13px] font-semibold text-slate-900 dark:text-[#F8F8F8]">
                  Send this submission request to all {audienceSummary.recipient_count} students?
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  <strong>{selectedFormComp?.name}</strong> &bull;{" "}
                  <strong>{selectedFormSem?.display_name}</strong> &bull; Notification appears immediately in student portals.
                </p>
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={() => setShowPublishConfirm(false)}
                    className="px-3.5 h-9 rounded-xl border border-slate-300 dark:border-[#333] bg-white dark:bg-[#202020] text-[13px] font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    Back
                  </button>
                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={() => submitFormModal(true)}
                    className="inline-flex items-center gap-1.5 px-4 h-9 rounded-xl bg-[#337418] hover:bg-[#295f13] dark:bg-[#5DD62C] dark:hover:bg-[#4ec224] text-white dark:text-[#0F0F0F] text-[13px] font-semibold cursor-pointer disabled:opacity-50"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{isSaving ? "Publishing..." : `Confirm & Notify ${audienceSummary.recipient_count} Students`}</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="px-5 py-3.5 border-t border-slate-100 dark:border-[#262626] flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 h-10 rounded-xl text-sm font-medium text-slate-500 dark:text-[#A3A3A3] hover:text-slate-900 dark:hover:text-[#F8F8F8] hover:bg-slate-100/80 dark:hover:bg-[#202020] cursor-pointer"
                >
                  Cancel
                </button>
                {(!editingRequest || editingRequest.status === "draft") && (
                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={() => submitFormModal(false)}
                    className="px-4 h-10 rounded-xl border border-slate-300 dark:border-[#2e2e2e] bg-transparent hover:bg-slate-50 dark:hover:bg-[#222222] text-sm font-medium text-slate-700 dark:text-[#E5E5E5] cursor-pointer disabled:opacity-50"
                  >
                    {isSaving ? "Saving..." : "Save as Draft"}
                  </button>
                )}
                {editingRequest && editingRequest.status !== "draft" ? (
                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={() => submitFormModal(false)}
                    className="px-5 h-10 rounded-xl bg-[#337418] hover:bg-[#295f13] text-white dark:bg-[#5DD62C] dark:hover:bg-[#4ec224] dark:text-[#0F0F0F] text-sm font-semibold cursor-pointer disabled:opacity-50"
                  >
                    {isSaving ? "Saving..." : "Save Changes"}
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={() => {
                      if (validateModalForm()) {
                        setShowPublishConfirm(true);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 px-5 h-10 rounded-xl bg-[#337418] hover:bg-[#295f13] text-white dark:bg-[#5DD62C] dark:hover:bg-[#4cb824] dark:text-[#0F0F0F] text-sm font-semibold shadow-2xs cursor-pointer disabled:opacity-50"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Publish &amp; Notify Students</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* LIFECYCLE CONFIRMATION MODAL                                        */}
      {/* =================================================================== */}
      {confirmAction && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 dark:bg-black/75 backdrop-blur-xs">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="csr-confirm-title"
            className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-[#2d2d2d] bg-white dark:bg-[#181818] shadow-2xl p-5 sm:p-6 space-y-4"
          >
            <h3 id="csr-confirm-title" className="pgpa-h3 text-slate-900 dark:text-[#F8F8F8]">
              {confirmAction.type === "publish"
                ? `Send this submission request to all ${audienceSummary.recipient_count} students?`
                : confirmAction.type === "close"
                ? "Close Submission Request?"
                : confirmAction.type === "archive"
                ? "Archive Submission Request?"
                : "Delete Submission Request?"}
            </h3>

            {confirmAction.type === "delete" ? (
              <div className="space-y-3">
                <div className="rounded-xl border border-slate-200 dark:border-[#2e2e2e] bg-slate-50 dark:bg-[#202020] p-3.5 space-y-1.5 text-[13px]">
                  <p className="font-semibold text-slate-900 dark:text-[#F8F8F8]">
                    {confirmAction.item.title}
                  </p>
                  <p className="text-xs text-slate-600 dark:text-[#B0B0B0]">
                    Component: <span className="font-medium text-slate-800 dark:text-[#E5E5E5]">{confirmAction.item.component_name}</span>
                  </p>
                  <p className="text-xs text-slate-600 dark:text-[#B0B0B0]">
                    Semester: <span className="font-medium text-slate-800 dark:text-[#E5E5E5]">{confirmAction.item.semester_display_name}</span>
                  </p>
                </div>
                <div className="rounded-xl border border-rose-200 dark:border-rose-900/50 bg-rose-50/70 dark:bg-rose-950/30 p-3 flex items-start gap-2.5 text-xs text-rose-800 dark:text-rose-200 leading-relaxed">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
                  <span>
                    Deleting this request will permanently remove the request and its associated student notification campaign. Submitted PGPA achievements and student records remain preserved.
                  </span>
                </div>
              </div>
            ) : (
              <p className="text-sm text-slate-600 dark:text-[#B0B0B0] leading-relaxed">
                {confirmAction.type === "publish"
                  ? `All ${audienceSummary.recipient_count} enrolled students will receive "${confirmAction.item.title}" for ${confirmAction.item.component_name} (${confirmAction.item.semester_display_name}).`
                  : confirmAction.type === "close"
                  ? `Closing "${confirmAction.item.title}" removes it from active student notifications while preserving all existing PGPA submissions.`
                  : `Archiving "${confirmAction.item.title}" moves it to your archived list without deleting any student submissions.`}
              </p>
            )}

            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={isActionRunning}
                onClick={() => setConfirmAction(null)}
                className="w-full sm:w-auto px-4 h-10 rounded-xl border border-slate-300 dark:border-[#333] text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#222] cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isActionRunning}
                onClick={executeLifecycleConfirm}
                className={`w-full sm:w-auto px-4 h-10 rounded-xl text-sm font-semibold cursor-pointer disabled:opacity-50 ${
                  confirmAction.type === "publish"
                    ? "bg-[#337418] hover:bg-[#295f13] dark:bg-[#5DD62C] dark:hover:bg-[#4ec224] text-white dark:text-[#0F0F0F]"
                    : confirmAction.type === "archive"
                    ? "bg-slate-800 hover:bg-slate-900 text-white dark:bg-[#5DD62C] dark:text-[#0F0F0F]"
                    : "bg-rose-600 hover:bg-rose-700 text-white"
                }`}
              >
                {isActionRunning
                  ? confirmAction.type === "delete"
                    ? "Deleting..."
                    : "Processing..."
                  : confirmAction.type === "delete"
                  ? "Delete Request"
                  : "Confirm"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Floating Feedback Toast */}
      {toastNotification && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-20 md:bottom-6 right-4 z-[80] max-w-sm rounded-xl border px-4 py-3 shadow-xl flex items-center gap-2.5 text-sm font-medium transition-all ${
            toastNotification.type === "success"
              ? "border-emerald-200 dark:border-[#337418] bg-white dark:bg-[#181818] text-emerald-800 dark:text-[#5DD62C]"
              : "border-rose-200 dark:border-rose-900 bg-white dark:bg-[#181818] text-rose-700 dark:text-rose-300"
          }`}
        >
          {toastNotification.type === "success" ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 shrink-0" />
          )}
          <span className="flex-1">{toastNotification.message}</span>
          <button
            type="button"
            onClick={() => setToastNotification(null)}
            aria-label="Close notification"
            className="p-1 opacity-60 hover:opacity-100 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* =================================================================== */}
      {/* REQUEST PROGRESS & STUDENT RECIPIENTS DETAIL MODAL                  */}
      {/* =================================================================== */}
      {(detailRequest || loadingDetail) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 dark:bg-black/75 backdrop-blur-xs">
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-3xl max-h-[88vh] flex flex-col rounded-2xl border border-slate-200 dark:border-[#2d2d2d] bg-white dark:bg-[#181818] shadow-2xl overflow-hidden"
          >
            {loadingDetail || !detailRequest ? (
              <div className="p-12 text-center space-y-2">
                <div className="h-7 w-7 rounded-full border-2 border-[#FFB347] dark:border-[#5DD62C] border-t-transparent animate-spin mx-auto" />
                <p className="text-xs text-slate-500">Loading cohort progress...</p>
              </div>
            ) : (
              <>
                <div className="px-5 py-4 border-b border-slate-100 dark:border-[#262626] flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-[#242424] flex items-center justify-center text-slate-700 dark:text-[#5DD62C] shrink-0">
                      <ComponentIcon slug={detailRequest.component_slug} className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="pgpa-h3 text-slate-900 dark:text-[#F8F8F8]">
                          {detailRequest.title}
                        </h3>
                        {renderStatusPill(detailRequest.effective_status)}
                      </div>
                      <p className="text-xs sm:text-[13px] text-slate-500 dark:text-[#A3A3A3] mt-1">
                        {detailRequest.component_name} &mdash; {detailRequest.semester_display_name} &bull; Deadline:{" "}
                        {formatShortIstDate(detailRequest.deadline)}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDetailRequest(null)}
                    aria-label="Close progress viewer"
                    className="p-2 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-[#242424] cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* Progress Strip */}
                <div className="px-5 py-3.5 bg-slate-50/70 dark:bg-[#141414] border-b border-slate-100 dark:border-[#262626] space-y-2.5">
                  <p className="text-[13px] text-slate-700 dark:text-slate-300 leading-relaxed">{detailRequest.message}</p>
                  <div className="grid grid-cols-3 gap-2.5 pt-1 text-center text-xs">
                    <div className="p-3 rounded-xl bg-white dark:bg-[#1e1e1e] border border-slate-200 dark:border-[#2a2a2a]">
                      <span className="text-xs text-slate-500 dark:text-[#A3A3A3] font-medium block">Submitted</span>
                      <span className="text-base sm:text-lg font-semibold text-emerald-600 dark:text-[#5DD62C] mt-0.5 block">
                        {detailRequest.submitted_count} / {detailRequest.total_recipients}
                      </span>
                    </div>
                    <div className="p-3 rounded-xl bg-white dark:bg-[#1e1e1e] border border-slate-200 dark:border-[#2a2a2a]">
                      <span className="text-xs text-slate-500 dark:text-[#A3A3A3] font-medium block">Pending</span>
                      <span className="text-base sm:text-lg font-semibold text-amber-600 dark:text-amber-400 mt-0.5 block">
                        {detailRequest.pending_count}
                      </span>
                    </div>
                    <div className="p-3 rounded-xl bg-white dark:bg-[#1e1e1e] border border-slate-200 dark:border-[#2a2a2a]">
                      <span className="text-xs text-slate-500 dark:text-[#A3A3A3] font-medium block">Read Notice</span>
                      <span className="text-base sm:text-lg font-semibold text-slate-800 dark:text-slate-100 mt-0.5 block">
                        {detailRequest.read_count}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Recipient Filter & Search */}
                <div className="px-5 py-3 border-b border-slate-100 dark:border-[#262626] flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex gap-1.5">
                    {(["all", "pending", "submitted"] as const).map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setDetailFilter(t)}
                        className={`px-3 h-8 rounded-lg text-xs font-medium capitalize cursor-pointer ${
                          detailFilter === t
                            ? "bg-[#337418] text-white dark:bg-[#5DD62C] dark:text-[#0F0F0F] font-semibold"
                            : "bg-slate-100 dark:bg-[#222] text-slate-600 dark:text-slate-300"
                        }`}
                      >
                        {t === "all"
                          ? `All (${detailRequest.total_recipients})`
                          : t === "pending"
                          ? `Pending (${detailRequest.pending_count})`
                          : `Submitted (${detailRequest.submitted_count})`}
                      </button>
                    ))}
                  </div>
                  <input
                    type="text"
                    value={detailSearch}
                    onChange={(e) => setDetailSearch(e.target.value)}
                    placeholder="Filter student name or reg no..."
                    className="h-9 px-3 rounded-lg border border-slate-200 dark:border-[#2e2e2e] bg-white dark:bg-[#141414] text-sm w-full sm:w-60"
                  />
                </div>

                {/* Recipients Table */}
                <div className="flex-1 overflow-y-auto px-5 py-3">
                  {filteredDetailRecipients.length === 0 ? (
                    <p className="text-sm text-slate-400 text-center py-8">
                      No matching student records.
                    </p>
                  ) : (
                    <table className="w-full text-left text-[13px]">
                      <thead className="text-xs font-semibold text-slate-500 dark:text-[#A3A3A3] border-b border-slate-100 dark:border-[#262626]">
                        <tr>
                          <th className="py-2.5 pr-3">Reg. No</th>
                          <th className="py-2.5 pr-3">Student Name</th>
                          <th className="py-2.5 pr-3">Mentor</th>
                          <th className="py-2.5 pr-3">Read</th>
                          <th className="py-2.5 text-right">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-[#242424]">
                        {filteredDetailRecipients.map((rec) => (
                          <tr key={rec.id}>
                            <td className="py-2.5 pr-3 font-mono font-medium text-slate-700 dark:text-slate-300">
                              {rec.register_number}
                            </td>
                            <td className="py-2.5 pr-3 font-medium text-slate-900 dark:text-[#F8F8F8]">
                              {rec.student_name}
                            </td>
                            <td className="py-2.5 pr-3 text-slate-500 dark:text-slate-400">
                              {rec.mentor_name || "—"}
                            </td>
                            <td className="py-2.5 pr-3 text-xs">
                              {rec.read_at ? (
                                <span className="text-slate-600 dark:text-slate-300">Read</span>
                              ) : (
                                <span className="text-slate-400">Unread</span>
                              )}
                            </td>
                            <td className="py-2.5 text-right">
                              {rec.submission_status === "submitted" ? (
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-[#5DD62C]">
                                  <CheckCircle2 className="w-3 h-3" />
                                  Submitted
                                </span>
                              ) : (
                                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300">
                                  Pending
                                </span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
