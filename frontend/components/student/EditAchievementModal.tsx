"use client";

import React, { useState, useEffect } from "react";
import { AchievementResponse, AchievementCreate, AchievementFileResponse } from "@/types/achievement";
import { api } from "@/lib/api-client";
import { formatSemester } from "@/lib/format-semester";

interface EditAchievementModalProps {
  isOpen: boolean;
  onClose: () => void;
  achievement: AchievementResponse | null;
  onSave: (achievementId: string, updatedFields: Partial<AchievementCreate>) => Promise<void>;
  onRefreshed?: () => Promise<void>;
}

export const EditAchievementModal: React.FC<EditAchievementModalProps> = ({
  isOpen,
  onClose,
  achievement,
  onSave,
  onRefreshed,
}) => {
  const isAcademics =
    achievement?.component_slug === "academics-gpa" ||
    achievement?.component_name?.toLowerCase().includes("academic") ||
    achievement?.component_name?.toLowerCase().includes("gpa");

  const isClubsAndCells =
    achievement?.component_slug === "clubs-and-cells" ||
    achievement?.component_name?.toLowerCase().includes("club");

  const isOnlineCert =
    achievement?.component_slug === "online-certifications" ||
    achievement?.component_name?.toLowerCase().includes("online certification");

  // General fields
  const [title, setTitle] = useState("");
  const [activityType, setActivityType] = useState("Certification");
  const [organizer, setOrganizer] = useState("");
  const [eventDate, setEventDate] = useState("");
  const [outcome, setOutcome] = useState("");
  const [description, setDescription] = useState("");

  // Academics specific
  const [gpa, setGpa] = useState("");

  // Clubs & Cells specific
  const [clubName, setClubName] = useState("");
  const [roleCategory, setRoleCategory] = useState("Member");
  const [eventLevel, setEventLevel] = useState("Within College");
  const [activityName, setActivityName] = useState("");

  // Online Certifications specific
  const [onlineCourse, setOnlineCourse] = useState("");
  const [onlineProvider, setOnlineProvider] = useState("IITB Spoken Tutorials");
  const [onlineCustomProvider, setOnlineCustomProvider] = useState("");

  // Certificate Status and Remarks
  const [certificateStatus, setCertificateStatus] = useState<"uploaded" | "yet_to_receive" | "not_provided">("uploaded");
  const [remarks, setRemarks] = useState("");

  const [attachedFiles, setAttachedFiles] = useState<AchievementFileResponse[]>([]);
  const [newEvidenceFile, setNewEvidenceFile] = useState<File | null>(null);
  const [newFileCategory, setNewFileCategory] = useState<string>("certificate");
  const [deletingFileId, setDeletingFileId] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (achievement) {
      const meta = achievement.component_metadata || {};
      setTitle(achievement.title || "");
      setActivityType(achievement.activity_type || "Certification");
      setOrganizer(achievement.organizer || "");
      setEventDate(
        achievement.event_date
          ? achievement.event_date.split("T")[0]
          : new Date().toISOString().split("T")[0]
      );
      setOutcome(achievement.outcome || "");
      setDescription(achievement.description || "");

      // Certificate Status & Remarks
      const cStatus = (achievement.certificate_status || meta.certificate_status || "uploaded") as "uploaded" | "yet_to_receive" | "not_provided";
      setCertificateStatus(cStatus === "yet_to_receive" || cStatus === "not_provided" ? cStatus : "uploaded");
      setRemarks(achievement.remarks || meta.remarks || "");

      // Academics
      if (meta.gpa !== undefined) {
        setGpa(meta.gpa.toString());
      } else if (achievement.outcome && !isNaN(parseFloat(achievement.outcome))) {
        setGpa(achievement.outcome);
      } else {
        setGpa("");
      }

      // Clubs & Cells
      setClubName(meta.club_name || achievement.organizer || "");
      setRoleCategory(meta.role_category || "Member");
      setEventLevel(meta.event_level || "Within College");
      setActivityName(achievement.title || "");

      // Online Certifications
      if (isOnlineCert) {
        const rawTitle = achievement.title || "";
        const cName = meta.course_name || rawTitle.replace(/\s*\([^)]*\)$/, "") || rawTitle;
        setOnlineCourse(cName);
        const rawProv = meta.provider || achievement.organizer || "IITB Spoken Tutorials";
        const standardProviders = [
          "IITB Spoken Tutorials",
          "Coursera",
          "edX",
          "Udemy",
          "AWS / Google Cloud / Microsoft",
        ];
        if (standardProviders.includes(rawProv)) {
          setOnlineProvider(rawProv);
          setOnlineCustomProvider("");
        } else {
          setOnlineProvider("Other Approved Platform");
          setOnlineCustomProvider(meta.custom_provider || (achievement.organizer && !standardProviders.includes(achievement.organizer) ? achievement.organizer : ""));
        }
      }

      setAttachedFiles(achievement.files || []);
      setNewEvidenceFile(null);
      setError(null);
    }
  }, [achievement, isOpen]);

  // Live calculation helpers
  const calculatedGradePreview = React.useMemo(() => {
    if (!isAcademics || !gpa) return null;
    const gpaNum = parseFloat(gpa);
    if (isNaN(gpaNum) || gpaNum < 0 || gpaNum > 10) return null;
    if (gpaNum >= 9.0) return { grade: "O", gp: 10.0, label: "Outstanding" };
    if (gpaNum >= 7.0) return { grade: "A+", gp: 9.0, label: "Excellent" };
    if (gpaNum >= 4.0) return { grade: "A", gp: 8.0, label: "Very Good" };
    if (gpaNum >= 2.0) return { grade: "B+", gp: 7.0, label: "Good" };
    if (gpaNum >= 1.0) return { grade: "B", gp: 6.0, label: "Fair" };
    return { grade: "C", gp: 5.0, label: "Satisfactory" };
  }, [isAcademics, gpa]);

  const calculatedClubsPointsPreview = React.useMemo(() => {
    if (!isClubsAndCells) return 0;
    if (roleCategory === "Member") return 100;
    if (roleCategory === "MAGIC") return 200;
    if (roleCategory === "Event Coordinator") return 200;
    if (roleCategory === "Volunteer") return 100;
    if (roleCategory === "Event Participation") {
      switch (eventLevel) {
        case "Within College": return 100;
        case "Within State (Other College)": return 200;
        case "National Level (Other State)": return 300;
        case "International Level (In College / Others)": return 400;
        case "International Level (Other Country)": return 500;
        default: return 100;
      }
    }
    if (roleCategory === "Winner") {
      switch (eventLevel) {
        case "Within College": return 200;
        case "Within State (Other College)": return 300;
        case "National Level (Other State)": return 500;
        case "International Level (In College / Others)": return 600;
        case "International Level (Other Country)": return 700;
        default: return 200;
      }
    }
    return 100;
  }, [isClubsAndCells, roleCategory, eventLevel]);

  if (!isOpen || !achievement) return null;

  const isApproved = achievement.status === "approved";
  const isPending = achievement.status === "pending";

  const handleDeleteEvidence = async (fileId: string) => {
    try {
      setDeletingFileId(fileId);
      setError(null);
      await api.deleteEvidenceFile(achievement.id, fileId);
      setAttachedFiles((prev) => prev.filter((f) => f.id !== fileId));
      if (onRefreshed) await onRefreshed();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to remove evidence file.";
      setError(msg);
    } finally {
      setDeletingFileId(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (isApproved) {
      setError("Approved submissions are permanently locked and cannot be revised by students. Contact your mentor to revert verification first.");
      return;
    }

    try {
      setIsSubmitting(true);
      setError(null);

      // 1. If student attached a replacement or additional evidence file, upload it
      if (newEvidenceFile) {
        const uploadCat =
          achievement.component_slug === "internship"
            ? newFileCategory === "offer_letter" || newFileCategory === "completion_certificate"
              ? newFileCategory
              : "offer_letter"
            : "certificate";
        await api.uploadEvidenceFile(achievement.id, newEvidenceFile, uploadCat);
      }

      // 2. Prepare payload based on component
      if (isAcademics) {
        const gpaNum = parseFloat(gpa);
        if (isNaN(gpaNum) || gpaNum < 0 || gpaNum > 10) {
          setError("Please enter a valid GPA between 0.00 and 10.00.");
          setIsSubmitting(false);
          return;
        }

        const semDisplay = formatSemester(achievement.semester_id, achievement.semester?.display_name || achievement.semester_name) || "Current Semester";
        await onSave(achievement.id, {
          title: `${semDisplay} GPA: ${gpaNum.toFixed(2)}`,
          activity_type: "Academic GPA",
          outcome: gpaNum.toFixed(2),
          certificate_status: certificateStatus,
          remarks: remarks.trim() || undefined,
          component_metadata: {
            gpa: gpaNum,
            scale: "10.00",
          },
        });
      } else if (isClubsAndCells) {
        const effectiveClub = clubName.trim();
        const finalTitle = activityName.trim() || (effectiveClub ? `${effectiveClub} (${roleCategory})` : `Clubs & Cells (${roleCategory})`);
        const finalLevel = (roleCategory === "Event Participation" || roleCategory === "Winner") ? eventLevel : undefined;
        await onSave(achievement.id, {
          title: finalTitle,
          organizer: effectiveClub || undefined,
          activity_type: roleCategory,
          event_date: eventDate || undefined,
          outcome: `${roleCategory}${finalLevel ? ` (${finalLevel})` : ""} - ${calculatedClubsPointsPreview} Points`,
          certificate_status: certificateStatus,
          remarks: remarks.trim() || undefined,
          component_metadata: {
            club_name: effectiveClub,
            role_category: roleCategory,
            event_level: finalLevel,
            calculated_points: calculatedClubsPointsPreview,
          },
        });
      } else if (isOnlineCert) {
        const effectiveProvider = onlineProvider === "Other Approved Platform" ? onlineCustomProvider.trim() : onlineProvider;
        if (onlineProvider === "Other Approved Platform") {
          if (!effectiveProvider) {
            setError("Please enter the Platform / Provider Name.");
            setIsSubmitting(false);
            return;
          }
          if (effectiveProvider.length > 120) {
            setError("Platform / Provider Name cannot exceed 120 characters.");
            setIsSubmitting(false);
            return;
          }
        }
        const courseTrimmed = onlineCourse.trim();
        if (!courseTrimmed) {
          setError("Please provide a certification course title.");
          setIsSubmitting(false);
          return;
        }
        const finalTitle = `${courseTrimmed} (${effectiveProvider})`;
        await onSave(achievement.id, {
          title: finalTitle,
          activity_type: effectiveProvider,
          organizer: effectiveProvider,
          event_date: eventDate || undefined,
          outcome: achievement.outcome || "Completed",
          description: description.trim() || undefined,
          certificate_status: certificateStatus,
          remarks: remarks.trim() || undefined,
          component_metadata: {
            ...(achievement.component_metadata || {}),
            course_name: courseTrimmed,
            provider: onlineProvider,
            custom_provider: onlineProvider === "Other Approved Platform" ? effectiveProvider : undefined,
            category: (achievement.component_metadata as any)?.category || achievement.outcome || "Completed",
          },
        });
      } else {
        if (!title.trim()) {
          setError("Please provide an achievement title.");
          setIsSubmitting(false);
          return;
        }

        await onSave(achievement.id, {
          title: title.trim(),
          activity_type: activityType,
          organizer: organizer.trim() || undefined,
          event_date: eventDate || undefined,
          outcome: outcome.trim() || undefined,
          description: description.trim() || undefined,
          certificate_status: certificateStatus,
          remarks: remarks.trim() || undefined,
          component_metadata: achievement.component_metadata || undefined,
        });
      }

      if (onRefreshed) {
        await onRefreshed();
      }

      onClose();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to update achievement.";
      setError(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-[#181818] border border-slate-200 dark:border-[#292929] shadow-2xl overflow-hidden flex flex-col max-h-[90vh] transition-colors">
        {/* Header */}
        <div className="flex items-center justify-between px-5 sm:px-6 py-4 border-b border-slate-200 dark:border-[#292929] shrink-0">
          <div className="min-w-0">
            <h3 className="pgpa-h3 text-slate-900 dark:text-[#F8F8F8]">
              {isApproved ? "Revise Approved Achievement" : "Edit Achievement"}
            </h3>
            <p className="text-[13px] text-slate-500 dark:text-[#A3A3A3] mt-0.5 truncate">
              Update activity details or replace evidence
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close edit dialog"
            className="rounded-lg p-2 text-slate-400 hover:text-slate-700 dark:hover:text-[#F8F8F8] hover:bg-slate-100 dark:hover:bg-[#202020] transition-colors cursor-pointer min-h-[36px] min-w-[36px] flex items-center justify-center shrink-0"
          >
            <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Scrollable Form Body */}
        <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-4 overflow-y-auto">
          {error && (
            <div className="rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 p-3 text-xs text-rose-700 dark:text-rose-300">
              {error}
            </div>
          )}

          {/* Controlled Revision Workflow Banner */}
          {isApproved && (
            <div className="rounded-xl bg-amber-50 dark:bg-[#2A2012] border border-amber-200/80 dark:border-amber-800/80 p-3.5 text-xs text-amber-800 dark:text-[#FCD34D] flex items-start gap-2.5">
              <svg className="h-5 w-5 text-amber-600 dark:text-[#FCD34D] shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z" />
              </svg>
              <div>
                <p className="font-semibold">Controlled Revision Workflow</p>
                <p className="mt-0.5 text-xs leading-relaxed">
                  Saving changes resets this approved record to Pending Review for mentor re-verification.
                </p>
              </div>
            </div>
          )}

          {/* Pending Submission Notice */}
          {isPending && (
            <div className="rounded-xl bg-emerald-50/70 dark:bg-[#202020] border border-emerald-200 dark:border-[#337418]/70 p-3 text-xs text-emerald-900 dark:text-[#5DD62C] flex items-start gap-2">
              <svg className="h-4 w-4 text-[#337418] dark:text-[#5DD62C] shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M11.25 11.25l.041-.02a.75.75 0 011.063.852l-.708 2.836a.75.75 0 001.063.853l.041-.021M21 12a9 9 0 11-18 0 9 9 0 0118 0zm-9-3.75h.008v.008H12V8.25z" />
              </svg>
              <p className="text-xs leading-relaxed">
                Currently in the mentor review queue. Update fields or replace evidence anytime.
              </p>
            </div>
          )}

          {/* Component Banner */}
          <div className="rounded-xl bg-slate-50 dark:bg-[#141414] px-3.5 py-2.5 border border-slate-200 dark:border-[#292929] flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500 dark:text-[#A3A3A3]">
              Component
            </span>
            <p className="text-[13px] font-semibold text-slate-900 dark:text-[#F8F8F8] truncate">
              {achievement.component_name || "PGPA Component"}
            </p>
          </div>

          {/* Component-Specific Form Content */}
          {isAcademics ? (
            <div className="space-y-4">
              <div className="rounded-xl border border-emerald-200 dark:border-[#337418]/70 bg-emerald-50/50 dark:bg-[#337418]/20 p-3.5">
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <span className="text-[13px] font-semibold text-emerald-950 dark:text-[#5DD62C]">
                    Academics GPA
                  </span>
                  {calculatedGradePreview && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#337418] dark:bg-[#5DD62C] text-white dark:text-[#0F0F0F] font-semibold text-xs">
                      Grade {calculatedGradePreview.grade} ({calculatedGradePreview.gp} GP)
                    </span>
                  )}
                </div>
                <p className="text-xs text-emerald-800 dark:text-[#CFCFCF] mb-3">
                  Anna University GPA (0.00–10.00 scale) per Table B rules.
                </p>

                <div>
                  <label className="block text-[13px] font-medium text-slate-700 dark:text-[#CFCFCF] mb-1.5">
                    Semester GPA (0.00 – 10.00) <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    max="10"
                    required
                    value={gpa}
                    onChange={(e) => setGpa(e.target.value)}
                    placeholder="e.g. 8.75"
                    className="w-full px-3.5 py-2 text-sm font-medium rounded-xl border border-slate-300 dark:border-[#2e2e2e] bg-white dark:bg-[#202020] text-slate-900 dark:text-[#F5F5F5] placeholder:text-slate-400 dark:placeholder:text-[#808080] focus:outline-none focus:border-[#337418] dark:focus:border-[#5DD62C] focus:ring-1 focus:ring-[#337418] dark:focus:ring-[#5DD62C] h-10"
                  />
                </div>
              </div>
            </div>
          ) : isClubsAndCells ? (
            <div className="space-y-4">
              {/* Clubs & Organizations Participation Header */}
              <div className="rounded-xl border border-emerald-200 dark:border-[#337418]/70 bg-emerald-50/50 dark:bg-[#337418]/20 p-3.5 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[13px] font-semibold text-emerald-950 dark:text-[#5DD62C]">
                    Clubs &amp; Cells Participation
                  </p>
                  <p className="text-xs text-emerald-800 dark:text-[#CFCFCF] truncate">
                    {roleCategory} {roleCategory === "Event Participation" || roleCategory === "Winner" ? `(${eventLevel})` : ""}
                  </p>
                </div>
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#337418] dark:bg-[#5DD62C] text-white dark:text-[#0F0F0F] font-semibold text-xs shrink-0">
                  {calculatedClubsPointsPreview} Pts
                </span>
              </div>

              {/* Club / Organization Name */}
              <div>
                <label className="block text-[13px] font-medium text-slate-700 dark:text-[#CFCFCF] mb-1.5">
                  Organization / Club Name (Optional)
                </label>
                <input
                  type="text"
                  value={clubName}
                  onChange={(e) => setClubName(e.target.value)}
                  placeholder="e.g. Rotary Club, CSI, GDSC, Music Club or any external org"
                  className="w-full px-3.5 py-2 text-sm font-medium rounded-xl border border-slate-300 dark:border-[#2e2e2e] bg-white dark:bg-[#202020] text-slate-900 dark:text-[#F5F5F5] focus:outline-none focus:border-[#337418] dark:focus:border-[#5DD62C] focus:ring-1 focus:ring-[#337418] dark:focus:ring-[#5DD62C] h-10"
                />
              </div>

              {/* Role Category */}
              <div>
                <label className="block text-[13px] font-medium text-slate-700 dark:text-[#CFCFCF] mb-1.5">
                  Participation Category
                </label>
                <select
                  value={roleCategory}
                  onChange={(e) => setRoleCategory(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm font-medium rounded-xl border border-slate-300 dark:border-[#2e2e2e] bg-white dark:bg-[#202020] text-slate-900 dark:text-[#F5F5F5] focus:outline-none focus:border-[#337418] dark:focus:border-[#5DD62C] focus:ring-1 focus:ring-[#337418] dark:focus:ring-[#5DD62C] h-10"
                >
                  <option value="Member">Club Member (100 Points)</option>
                  <option value="Event Participation">Event Participation (100 – 500 Points)</option>
                  <option value="Winner">Winner / Position Award (200 – 700 Points)</option>
                  <option value="MAGIC">MAGIC (200 Points)</option>
                  <option value="Event Coordinator">Event Coordinator (200 Points)</option>
                  <option value="Volunteer">Volunteer (100 Points)</option>
                </select>
              </div>

              {/* Event Level if Participation or Winner */}
              {(roleCategory === "Event Participation" || roleCategory === "Winner") && (
                <div>
                  <label className="block text-[13px] font-medium text-slate-700 dark:text-[#CFCFCF] mb-1.5">
                    Event Level
                  </label>
                  <select
                    value={eventLevel}
                    onChange={(e) => setEventLevel(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm font-medium rounded-xl border border-slate-300 dark:border-[#2e2e2e] bg-white dark:bg-[#202020] text-slate-900 dark:text-[#F5F5F5] focus:outline-none focus:border-[#337418] dark:focus:border-[#5DD62C] focus:ring-1 focus:ring-[#337418] dark:focus:ring-[#5DD62C] h-10"
                  >
                    <option value="Within College">Within College</option>
                    <option value="Within State (Other College)">Within State (Other College)</option>
                    <option value="National Level (Other State)">National Level (Other State)</option>
                    <option value="International Level (In College / Others)">International Level (In College / Others)</option>
                    <option value="International Level (Other Country)">International Level (Other Country)</option>
                  </select>
                </div>
              )}

              {/* Activity Name & Date */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-[13px] font-medium text-slate-700 dark:text-[#CFCFCF] mb-1.5">
                    Activity / Event Name (Optional)
                  </label>
                  <input
                    type="text"
                    value={activityName}
                    onChange={(e) => setActivityName(e.target.value)}
                    placeholder="e.g. Annual Hackathon 2026"
                    className="w-full px-3.5 py-2 text-sm font-medium rounded-xl border border-slate-300 dark:border-[#2e2e2e] bg-white dark:bg-[#202020] text-slate-900 dark:text-[#F5F5F5] focus:outline-none focus:border-[#337418] dark:focus:border-[#5DD62C] focus:ring-1 focus:ring-[#337418] dark:focus:ring-[#5DD62C] h-10"
                  />
                </div>
                <div>
                  <label className="block text-[13px] font-medium text-slate-700 dark:text-[#CFCFCF] mb-1.5">
                    Event Date
                  </label>
                  <input
                    type="date"
                    value={eventDate}
                    onChange={(e) => setEventDate(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm font-medium rounded-xl border border-slate-300 dark:border-[#2e2e2e] bg-white dark:bg-[#202020] text-slate-900 dark:text-[#F5F5F5] focus:outline-none focus:border-[#337418] dark:focus:border-[#5DD62C] focus:ring-1 focus:ring-[#337418] dark:focus:ring-[#5DD62C] h-10"
                  />
                </div>
              </div>
            </div>
          ) : isOnlineCert ? (
            <div className="space-y-4">
              <div className="rounded-xl border border-emerald-200 dark:border-[#337418]/70 bg-emerald-50/50 dark:bg-[#337418]/20 p-3.5 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[13px] font-semibold text-emerald-950 dark:text-[#5DD62C]">
                    Online Certification
                  </p>
                  <p className="text-xs text-emerald-800 dark:text-[#CFCFCF] truncate">
                    {onlineCourse || "Certification"} &bull; {onlineProvider === "Other Approved Platform" ? (onlineCustomProvider || "Other") : onlineProvider}
                  </p>
                </div>
                {achievement.outcome && (
                  <span className="text-xs font-semibold px-2.5 py-0.5 rounded-lg bg-white/90 dark:bg-[#141414] text-emerald-800 dark:text-[#5DD62C] shrink-0">
                    {achievement.outcome}
                  </span>
                )}
              </div>

              <div>
                <label className="block text-[13px] font-medium text-slate-700 dark:text-[#CFCFCF] mb-1.5">
                  Certification Course Title <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={onlineCourse}
                  onChange={(e) => setOnlineCourse(e.target.value)}
                  placeholder="e.g. Python for Data Science and Machine Learning"
                  className="w-full px-3.5 py-2 text-sm font-medium rounded-xl border border-slate-300 dark:border-[#2e2e2e] bg-white dark:bg-[#202020] text-slate-900 dark:text-[#F5F5F5] focus:outline-none focus:border-[#337418] dark:focus:border-[#5DD62C] focus:ring-1 focus:ring-[#337418] dark:focus:ring-[#5DD62C] h-10"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-[13px] font-medium text-slate-700 dark:text-[#CFCFCF] mb-1.5">
                    Platform / Provider <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={onlineProvider}
                    onChange={(e) => {
                      const val = e.target.value;
                      setOnlineProvider(val);
                      if (val !== "Other Approved Platform") {
                        setOnlineCustomProvider("");
                      }
                    }}
                    className="w-full px-3.5 py-2 text-sm font-medium rounded-xl border border-slate-300 dark:border-[#2e2e2e] bg-white dark:bg-[#202020] text-slate-900 dark:text-[#F5F5F5] focus:outline-none focus:border-[#337418] dark:focus:border-[#5DD62C] focus:ring-1 focus:ring-[#337418] dark:focus:ring-[#5DD62C] h-10"
                  >
                    <option value="IITB Spoken Tutorials">IITB Spoken Tutorials</option>
                    <option value="Coursera">Coursera</option>
                    <option value="edX">edX</option>
                    <option value="Udemy">Udemy</option>
                    <option value="AWS / Google Cloud / Microsoft">AWS / Google Cloud / Microsoft</option>
                    <option value="Other Approved Platform">Other Approved Platform</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[13px] font-medium text-slate-700 dark:text-[#CFCFCF] mb-1.5">
                    Completion Date
                  </label>
                  <input
                    type="date"
                    value={eventDate}
                    onChange={(e) => setEventDate(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm font-medium rounded-xl border border-slate-300 dark:border-[#2e2e2e] bg-white dark:bg-[#202020] text-slate-900 dark:text-[#F5F5F5] focus:outline-none focus:border-[#337418] dark:focus:border-[#5DD62C] focus:ring-1 focus:ring-[#337418] dark:focus:ring-[#5DD62C] h-10"
                  />
                </div>
              </div>

              {onlineProvider === "Other Approved Platform" && (
                <div>
                  <label className="block text-[13px] font-medium text-slate-700 dark:text-[#CFCFCF] mb-1.5">
                    Enter Platform / Provider Name <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={120}
                    value={onlineCustomProvider}
                    onChange={(e) => setOnlineCustomProvider(e.target.value)}
                    placeholder="Enter the approved platform name"
                    className="w-full px-3.5 py-2 text-sm font-medium rounded-xl border border-slate-300 dark:border-[#2e2e2e] bg-white dark:bg-[#202020] text-slate-900 dark:text-[#F5F5F5] focus:outline-none focus:border-[#337418] dark:focus:border-[#5DD62C] focus:ring-1 focus:ring-[#337418] dark:focus:ring-[#5DD62C] h-10"
                  />
                </div>
              )}



              <div>
                <label className="block text-[13px] font-medium text-slate-700 dark:text-[#CFCFCF] mb-1.5">
                  Brief Description / Highlights (Optional)
                </label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-300 dark:border-[#2e2e2e] bg-white dark:bg-[#202020] text-slate-900 dark:text-[#F5F5F5] placeholder:text-slate-400 dark:placeholder:text-[#808080] focus:outline-none focus:border-[#337418] dark:focus:border-[#5DD62C] focus:ring-1 focus:ring-[#337418] dark:focus:ring-[#5DD62C] resize-none"
                  placeholder="Provide context or key learning outcomes..."
                />
              </div>
            </div>
          ) : (
            <>
              {/* Title */}
              <div>
                <label className="block text-[13px] font-medium text-slate-700 dark:text-[#CFCFCF] mb-1.5">
                  Activity Title <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm font-medium rounded-xl border border-slate-300 dark:border-[#2e2e2e] bg-white dark:bg-[#202020] text-slate-900 dark:text-[#F5F5F5] placeholder:text-slate-400 dark:placeholder:text-[#808080] focus:outline-none focus:border-[#337418] dark:focus:border-[#5DD62C] focus:ring-1 focus:ring-[#337418] dark:focus:ring-[#5DD62C] h-10"
                  placeholder="e.g. NPTEL Elite Gold Cloud Computing"
                />
              </div>

              {/* Activity Type & Event Date */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-[13px] font-medium text-slate-700 dark:text-[#CFCFCF] mb-1.5">
                    Activity Type
                  </label>
                  <select
                    value={activityType}
                    onChange={(e) => setActivityType(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm font-medium rounded-xl border border-slate-300 dark:border-[#2e2e2e] bg-white dark:bg-[#202020] text-slate-900 dark:text-[#F5F5F5] focus:outline-none focus:border-[#337418] dark:focus:border-[#5DD62C] focus:ring-1 focus:ring-[#337418] dark:focus:ring-[#5DD62C] h-10"
                  >
                    <option value="Certification" className="dark:bg-[#181818] dark:text-[#F5F5F5]">Online Certification</option>
                    <option value="Hackathon" className="dark:bg-[#181818] dark:text-[#F5F5F5]">Hackathon / Contest</option>
                    <option value="Workshop" className="dark:bg-[#181818] dark:text-[#F5F5F5]">Technical Workshop</option>
                    <option value="Internship" className="dark:bg-[#181818] dark:text-[#F5F5F5]">Industry Internship</option>
                    <option value="Publication" className="dark:bg-[#181818] dark:text-[#F5F5F5]">Research Publication</option>
                    <option value="Community Service" className="dark:bg-[#181818] dark:text-[#F5F5F5]">Social / Community</option>
                    <option value="Club Activity" className="dark:bg-[#181818] dark:text-[#F5F5F5]">Student Club Activity</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[13px] font-medium text-slate-700 dark:text-[#CFCFCF] mb-1.5">
                    Event / Completion Date
                  </label>
                  <input
                    type="date"
                    value={eventDate}
                    onChange={(e) => setEventDate(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm font-medium rounded-xl border border-slate-300 dark:border-[#2e2e2e] bg-white dark:bg-[#202020] text-slate-900 dark:text-[#F5F5F5] focus:outline-none focus:border-[#337418] dark:focus:border-[#5DD62C] focus:ring-1 focus:ring-[#337418] dark:focus:ring-[#5DD62C] h-10"
                  />
                </div>
              </div>

              {/* Organizer */}
              <div>
                <label className="block text-[13px] font-medium text-slate-700 dark:text-[#CFCFCF] mb-1.5">
                  Organizing Body / Platform
                </label>
                <input
                  type="text"
                  value={organizer}
                  onChange={(e) => setOrganizer(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm font-medium rounded-xl border border-slate-300 dark:border-[#2e2e2e] bg-white dark:bg-[#202020] text-slate-900 dark:text-[#F5F5F5] placeholder:text-slate-400 dark:placeholder:text-[#808080] focus:outline-none focus:border-[#337418] dark:focus:border-[#5DD62C] focus:ring-1 focus:ring-[#337418] dark:focus:ring-[#5DD62C] h-10"
                  placeholder="e.g. NPTEL / IIT Madras, Coursera, LeetCode"
                />
              </div>

              {/* Outcome / Score */}
              <div>
                <label className="block text-[13px] font-medium text-slate-700 dark:text-[#CFCFCF] mb-1.5">
                  Outcome / Score / Grade
                </label>
                <input
                  type="text"
                  value={outcome}
                  onChange={(e) => setOutcome(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm font-medium rounded-xl border border-slate-300 dark:border-[#2e2e2e] bg-white dark:bg-[#202020] text-slate-900 dark:text-[#F5F5F5] placeholder:text-slate-400 dark:placeholder:text-[#808080] focus:outline-none focus:border-[#337418] dark:focus:border-[#5DD62C] focus:ring-1 focus:ring-[#337418] dark:focus:ring-[#5DD62C] h-10"
                  placeholder="e.g. 92% (Top 1%), First Place, Grade A+"
                />
              </div>

              {/* Description */}
              <div>
                <label className="block text-[13px] font-medium text-slate-700 dark:text-[#CFCFCF] mb-1.5">
                  Brief Description / Highlights
                </label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-300 dark:border-[#2e2e2e] bg-white dark:bg-[#202020] text-slate-900 dark:text-[#F5F5F5] placeholder:text-slate-400 dark:placeholder:text-[#808080] focus:outline-none focus:border-[#337418] dark:focus:border-[#5DD62C] focus:ring-1 focus:ring-[#337418] dark:focus:ring-[#5DD62C] resize-none"
                  placeholder="Provide context or key learning outcomes..."
                />
              </div>
            </>
          )}

          {/* Certificate / Supporting Evidence Options */}
          <div className="pt-2 border-t border-slate-200 dark:border-[#292929] space-y-3">
            <div className="flex items-center justify-between gap-2">
              <label className="block text-[13px] font-semibold text-slate-800 dark:text-[#F5F5F5]">
                Evidence Status
              </label>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium border ${
                  certificateStatus === "uploaded"
                    ? "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-[#337418]/25 dark:text-[#5DD62C] dark:border-[#337418]"
                    : certificateStatus === "yet_to_receive"
                    ? "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800"
                    : "bg-slate-100 text-slate-600 border-slate-200 dark:bg-[#202020] dark:text-slate-300 dark:border-[#2e2e2e]"
                }`}
              >
                {certificateStatus === "uploaded"
                  ? "Certificate Uploaded"
                  : certificateStatus === "yet_to_receive"
                  ? "Pending Issuance"
                  : "No Certificate"}
              </span>
            </div>

            {/* Three Clear Options */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => setCertificateStatus("uploaded")}
                className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                  certificateStatus === "uploaded"
                    ? "border-emerald-600 bg-emerald-50/60 dark:bg-[#337418]/20 dark:border-[#5DD62C] shadow-2xs ring-1 ring-emerald-500/35 dark:ring-[#5DD62C]/35"
                    : "border-slate-200 dark:border-[#292929] bg-white dark:bg-[#202020]"
                }`}
              >
                <span className="text-[13px] font-semibold text-slate-900 dark:text-[#F5F5F5] block">
                  Upload Document
                </span>
                <span className="text-xs text-slate-500 dark:text-[#A3A3A3] block mt-0.5">
                  Attach or replace PDF
                </span>
              </button>

              <button
                type="button"
                onClick={() => setCertificateStatus("yet_to_receive")}
                className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                  certificateStatus === "yet_to_receive"
                    ? "border-amber-600 bg-amber-50/70 dark:bg-amber-950/40 dark:border-amber-500 shadow-2xs ring-1 ring-amber-500"
                    : "border-slate-200 dark:border-[#292929] bg-white dark:bg-[#181818]"
                }`}
              >
                <span className="text-xs font-bold text-slate-900 dark:text-[#F5F5F5] block">
                  Yet to Receive
                </span>
                <span className="text-[10px] text-slate-500 dark:text-[#A3A3A3] block mt-0.5">
                  Awaiting issuance
                </span>
              </button>

              <button
                type="button"
                onClick={() => setCertificateStatus("not_provided")}
                className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                  certificateStatus === "not_provided"
                    ? "border-slate-700 bg-slate-100 dark:bg-[#181818] dark:border-slate-500 shadow-2xs ring-1 ring-slate-500"
                    : "border-slate-200 dark:border-[#292929] bg-white dark:bg-[#181818]"
                }`}
              >
                <span className="text-xs font-bold text-slate-900 dark:text-[#F5F5F5] block">
                  No Certificate
                </span>
                <span className="text-[10px] text-slate-500 dark:text-[#A3A3A3] block mt-0.5">
                  Verified by activity
                </span>
              </button>
            </div>

            {certificateStatus === "uploaded" && (
              <div className="space-y-3">
                {attachedFiles.length > 0 && (
                  <div className="space-y-2">
                    {attachedFiles.map((file) => (
                      <div
                        key={file.id}
                        className="flex items-center justify-between p-2.5 rounded-xl border border-slate-200 dark:border-[#292929] bg-slate-50/70 dark:bg-[#181818] text-xs"
                      >
                        <div className="flex items-center gap-2 truncate pr-2">
                          <span className="flex h-5 w-5 items-center justify-center rounded bg-rose-600 text-[9px] font-bold text-white shrink-0">
                            PDF
                          </span>
                          <span className="font-medium text-slate-900 dark:text-[#F5F5F5] truncate" title={file.original_filename}>
                            {file.original_filename}
                          </span>
                          {file.file_category === "offer_letter" && (
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-accent-subtle text-accent border border-accent/25 shrink-0">
                              Offer Letter
                            </span>
                          )}
                          {file.file_category === "completion_certificate" && (
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 shrink-0">
                              Completion Certificate
                            </span>
                          )}
                          <span className="text-[11px] text-slate-400 dark:text-[#A3A3A3] shrink-0">
                            ({(file.size_bytes / 1024).toFixed(0)} KB)
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleDeleteEvidence(file.id)}
                          disabled={deletingFileId === file.id}
                          title="Remove this evidence file"
                          className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer disabled:opacity-50 min-h-[32px]"
                        >
                          {deletingFileId === file.id ? (
                            <span className="h-3 w-3 animate-spin rounded-full border border-rose-600 border-t-transparent" />
                          ) : (
                            <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2}>
                              <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                            </svg>
                          )}
                          <span>Remove</span>
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {/* Upload Replacement / Additional PDF */}
                <div className="space-y-2">
                  {achievement?.component_slug === "internship" && (
                    <div>
                      <label className="block text-xs font-medium text-slate-600 dark:text-[#CFCFCF] mb-1">
                        Document Type
                      </label>
                      <select
                        value={
                          newFileCategory === "offer_letter" || newFileCategory === "completion_certificate"
                            ? newFileCategory
                            : attachedFiles.some((f) => f.file_category === "offer_letter")
                            ? "completion_certificate"
                            : "offer_letter"
                        }
                        onChange={(e) => setNewFileCategory(e.target.value)}
                        className="w-full rounded-lg border border-slate-200 dark:border-[#2e2e2e] bg-white dark:bg-[#181818] px-3 py-1.5 text-xs text-slate-900 dark:text-[#F5F5F5]"
                      >
                        <option value="offer_letter">Internship Offer Letter (PDF)</option>
                        <option value="completion_certificate">Internship Completion Certificate (PDF)</option>
                      </select>
                    </div>
                  )}
                  <label className="block text-xs font-medium text-slate-600 dark:text-[#CFCFCF] mb-1.5">
                    {attachedFiles.length > 0 ? "Replace or Add PDF (up to 5 MB)" : "Upload PDF (up to 5 MB)"}
                  </label>
                  <input
                    type="file"
                    accept=".pdf,application/pdf"
                    onChange={(e) => {
                      const f = e.target.files?.[0] || null;
                      setNewEvidenceFile(f);
                    }}
                    className="w-full text-xs text-slate-500 dark:text-[#A3A3A3] file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border file:border-slate-200 dark:file:border-[#2e2e2e] file:text-xs file:font-semibold file:bg-emerald-50 dark:file:bg-[#202020] file:text-[#2a6113] dark:file:text-[#5DD62C] hover:file:bg-emerald-100/70 dark:hover:file:bg-[#282828] cursor-pointer"
                  />
                  {newEvidenceFile && (
                    <p className="mt-1 text-[11px] text-emerald-600 dark:text-[#5EEAD4] font-medium">
                      ✓ Selected: {newEvidenceFile.name} ({(newEvidenceFile.size / 1024).toFixed(0)} KB)
                    </p>
                  )}
                </div>
              </div>
            )}

            {certificateStatus === "yet_to_receive" && (
              <div className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/30 p-3 text-xs text-amber-800 dark:text-amber-300">
                Awaiting certificate issuance from organizer. You can upload it later once received.
              </div>
            )}

            {certificateStatus === "not_provided" && (
              <div className="rounded-xl border border-slate-200 dark:border-[#292929] bg-slate-50 dark:bg-[#181818]/70 p-3 text-xs text-slate-600 dark:text-[#CBD5E1]">
                No certificate provided. Mentor will verify participation based on activity details.
              </div>
            )}
          </div>

          {/* Student Remarks */}
          <div className="pt-2 border-t border-slate-200 dark:border-[#292929]">
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="edit-remarks" className="block text-[13px] font-semibold text-slate-800 dark:text-[#F5F5F5]">
                Remarks (Optional)
              </label>
              <span className="text-xs text-slate-400 dark:text-[#A3A3A3]">
                {remarks.length} / 500
              </span>
            </div>
            <textarea
              id="edit-remarks"
              rows={2}
              maxLength={500}
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="Optional context about your activity..."
              className="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-300 dark:border-[#2e2e2e] bg-white dark:bg-[#202020] text-slate-900 dark:text-[#F5F5F5] placeholder:text-slate-400 dark:placeholder:text-[#808080] focus:outline-none focus:border-[#337418] dark:focus:border-[#5DD62C] focus:ring-1 focus:ring-[#337418] dark:focus:ring-[#5DD62C] resize-none"
            />
          </div>

          {/* Modal Actions */}
          <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5 pt-3 pb-[max(0.5rem,env(safe-area-inset-bottom,0px))] border-t border-slate-200 dark:border-[#292929]">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="w-full sm:w-auto px-4 h-10 text-sm font-medium rounded-xl text-slate-500 dark:text-[#A3A3A3] hover:text-slate-900 dark:hover:text-[#F8F8F8] hover:bg-slate-100/80 dark:hover:bg-[#202020] transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting || isApproved}
              className={`w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-5 h-10 text-sm font-semibold rounded-xl shadow-2xs transition-colors ${
                isApproved
                  ? "bg-slate-400 dark:bg-[#333333] text-white cursor-not-allowed opacity-60"
                  : "bg-[#337418] hover:bg-[#295f13] text-white dark:bg-[#5DD62C] dark:hover:bg-[#4ec224] dark:text-[#0F0F0F] cursor-pointer disabled:opacity-50"
              }`}
            >
              {isSubmitting && (
                <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent" />
              )}
              <span>{isApproved ? "Locked (Approved)" : "Save Changes"}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
