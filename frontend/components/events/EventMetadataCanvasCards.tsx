"use client";

import React, { useState } from "react";
import {
  EventMode,
  AudienceType,
  FormLayoutMode,
  EventAttachment,
  EventAudienceOption,
} from "@/types/events";
import { eventsApi, resolveEventAssetUrl } from "@/lib/events-api";
import { getStoredToken } from "@/lib/api-client";
import { SemesterResponse } from "@/types/achievement";
import { Bell, Calendar, ChevronDown, ChevronUp, Image as ImageIcon, Smartphone, Users } from "lucide-react";

export type MetadataPanelKey = "details" | "media" | "audience" | "notifications";

export interface UnifiedEventMetaState {
  title: string;
  subtitle: string;
  shortDescription: string;
  detailedDescription: string;
  category: string;
  customCategory: string;
  venue: string;
  mode: EventMode;
  meetingUrl: string;
  eventStartDate: string;
  eventStartTime: string;
  eventEndDate: string;
  eventEndTime: string;
  regStartDate: string;
  regStartTime: string;
  regDeadlineDate: string;
  regDeadlineTime: string;
  academicYear: string;
  semesterId: string;
  posterUrl: string;
  galleryImages: string[];
  attachments: EventAttachment[];
  audienceType: AudienceType;
  selectedAudienceId: string;
  contactPerson: string;
  contactEmail: string;
  contactPhone: string;
  instructions: string;
  termsConditions: string;
  registrationCapacity: string;
  allowMultipleResponses: boolean;
  allowEditSubmission: boolean;
  closeAfterDeadline: boolean;
  isRegistrationEnabled: boolean;
  notifyStudents: boolean;
  notificationTitle: string;
  notificationMessage: string;
  notificationImageUrl: string;
  notificationPriority: "normal" | "important" | "urgent";
  notificationDisplayMode: "bell_only" | "both";
  notificationCtaLabel: string;
  notificationTiming: "with_event" | "scheduled";
  notificationScheduledDate: string;
  notificationScheduledTime: string;
  sendUpdateNotification: boolean;
  updateMessage: string;
}

interface EventMetadataCanvasCardsProps {
  eventId?: string;
  isEdit: boolean;
  meta: UnifiedEventMetaState;
  onChange: (patch: Partial<UnifiedEventMetaState>) => void;
  layoutMode: FormLayoutMode;
  onChangeLayoutMode: (mode: FormLayoutMode) => void;
  semesters: SemesterResponse[];
  audienceOptions: EventAudienceOption[];
  selectedAudienceOption: EventAudienceOption;
  recipientCount: number | string;
  loadingAudience: boolean;
  openPanels: Record<MetadataPanelKey, boolean>;
  onTogglePanel: (panel: MetadataPanelKey) => void;
  themeColor: string;
  radiusClass: string;
  onError: (msg: string) => void;
  panelRefs?: Partial<Record<MetadataPanelKey, React.RefObject<HTMLDivElement | null>>>;
}

/**
 * Collapsible inline CCE Forms canvas cards for Event Details, Schedule,
 * Media/Drive Assets, Target Audience, and Student In-App Notifications.
 */
export const EventMetadataCanvasCards: React.FC<EventMetadataCanvasCardsProps> = ({
  eventId,
  isEdit,
  meta,
  onChange,
  layoutMode,
  onChangeLayoutMode,
  semesters,
  audienceOptions,
  selectedAudienceOption,
  recipientCount,
  loadingAudience,
  openPanels,
  onTogglePanel,
  themeColor,
  radiusClass,
  onError,
  panelRefs,
}) => {
  const [newGalleryUrl, setNewGalleryUrl] = useState("");
  const [newDocName, setNewDocName] = useState("");
  const [newDocUrl, setNewDocUrl] = useState("");
  const [uploadingPoster, setUploadingPoster] = useState(false);
  const [uploadingDoc, setUploadingDoc] = useState(false);

  const authToken = getStoredToken();

  const handlePosterUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingPoster(true);
    try {
      const res = await eventsApi.uploadEventFile(file, {
        eventId,
        uploadScope: "event_media",
      });
      onChange({ posterUrl: res.file_url || res.storage_reference });
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : "Failed to upload poster image");
    } finally {
      setUploadingPoster(false);
    }
  };

  const handleGalleryUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingPoster(true);
    try {
      const res = await eventsApi.uploadEventFile(file, {
        eventId,
        uploadScope: "event_media",
      });
      const urlVal = res.file_url || res.storage_reference;
      if (urlVal) {
        onChange({ galleryImages: [...meta.galleryImages, urlVal] });
      }
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : "Failed to upload gallery image");
    } finally {
      setUploadingPoster(false);
    }
  };

  const handleDocUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingDoc(true);
    try {
      const res = await eventsApi.uploadEventFile(file, {
        eventId,
        uploadScope: "event_media",
      });
      onChange({
        attachments: [
          ...meta.attachments,
          {
            name: file.name,
            url: res.file_url || res.storage_reference,
            type: res.mime_type,
            size: res.file_size,
          },
        ],
      });
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : "Failed to upload document");
    } finally {
      setUploadingDoc(false);
    }
  };

  const semesterLabel = semesters.find((s) => s.id === meta.semesterId)?.display_name || "All Semesters";

  return (
    <div className="space-y-4">
      {/* =================================================================== */}
      {/* A. EVENT INFORMATION, B. SCHEDULE, C. ACADEMIC, E. RULES            */}
      {/* =================================================================== */}
      <div
        ref={panelRefs?.details}
        className={`bg-white dark:bg-[#181818] border border-slate-200 dark:border-[#2d2d2d] shadow-xs overflow-hidden transition-all ${radiusClass}`}
      >
        <button
          type="button"
          onClick={() => onTogglePanel("details")}
          className="w-full px-5 py-4 flex items-center justify-between gap-3 text-left hover:bg-slate-50/70 dark:hover:bg-[#202020]/60 transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-3 min-w-0">
            <span
              className="w-8 h-8 rounded-lg flex items-center justify-center text-white shrink-0"
              style={{ backgroundColor: themeColor }}
            >
              <Calendar className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <h3 className="pgpa-h3 text-slate-900 dark:text-[#F8F8F8]">
                A. Event Information, Schedule &amp; Rules
              </h3>
              <p className="text-xs text-slate-500 dark:text-[#A3A3A3] truncate mt-0.5">
                {meta.category === "Other" && meta.customCategory ? meta.customCategory : meta.category} &bull;{" "}
                {meta.mode} &bull; {meta.venue || "Venue TBD"} &bull;{" "}
                {meta.eventStartDate || "Dates not set"} &bull; {semesterLabel}
              </p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 dark:text-slate-400 shrink-0">
            <span>{openPanels.details ? "Collapse" : "Configure"}</span>
            {openPanels.details ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </span>
        </button>

        {openPanels.details && (
          <div className="px-5 pb-5 pt-3 border-t border-slate-100 dark:border-[#262626] space-y-5">
            {/* A. Event Information */}
            <div className="space-y-3.5">
              <h4 className="text-[13px] font-semibold text-slate-900 dark:text-[#F8F8F8] border-b border-slate-100 dark:border-[#262626] pb-1.5">
                A. Event Information
              </h4>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                <div className="sm:col-span-2 lg:col-span-1">
                  <label className="block text-[13px] font-medium text-slate-700 dark:text-[#CFCFCF] mb-1.5">
                    Event Title *
                  </label>
                  <input
                    type="text"
                    value={meta.title}
                    onChange={(e) => onChange({ title: e.target.value })}
                    placeholder="Event title (pre-filled from form title)"
                    className="w-full h-10 rounded-xl border border-slate-200 dark:border-[#2d2d2d] bg-slate-50/70 dark:bg-[#141414] px-3 text-sm text-slate-900 dark:text-[#F8F8F8]"
                  />
                </div>

                <div>
                  <label className="block text-[13px] font-medium text-slate-700 dark:text-[#CFCFCF] mb-1.5">
                    Category
                  </label>
                  <select
                    value={meta.category}
                    onChange={(e) => onChange({ category: e.target.value })}
                    className="w-full h-10 rounded-xl border border-slate-200 dark:border-[#2d2d2d] bg-slate-50/70 dark:bg-[#141414] px-3 text-sm text-slate-900 dark:text-[#F8F8F8]"
                  >
                    <option value="Workshop">Workshop</option>
                    <option value="Seminar">Seminar</option>
                    <option value="Hackathon">Hackathon</option>
                    <option value="Competition">Competition</option>
                    <option value="Cultural">Cultural</option>
                    <option value="Sports">Sports</option>
                    <option value="Placement">Placement &amp; Training</option>
                    <option value="Certification">Certification Drive</option>
                    <option value="Internship">Internship / Industry</option>
                    <option value="Other">Custom / Other</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[13px] font-medium text-slate-700 dark:text-[#CFCFCF] mb-1.5">
                    Event Mode
                  </label>
                  <select
                    value={meta.mode}
                    onChange={(e) => onChange({ mode: e.target.value as EventMode })}
                    className="w-full h-10 rounded-xl border border-slate-200 dark:border-[#2d2d2d] bg-slate-50/70 dark:bg-[#141414] px-3 text-sm text-slate-900 dark:text-[#F8F8F8]"
                  >
                    <option value="Offline">Offline (On Campus)</option>
                    <option value="Online">Online (Virtual)</option>
                    <option value="Hybrid">Hybrid (In-Person + Stream)</option>
                  </select>
                </div>

                {meta.category === "Other" && (
                  <div>
                    <label className="block text-[13px] font-medium text-slate-700 dark:text-[#CFCFCF] mb-1.5">
                      Custom Category
                    </label>
                    <input
                      type="text"
                      value={meta.customCategory}
                      onChange={(e) => onChange({ customCategory: e.target.value })}
                      placeholder="e.g. Alumni Talk"
                      className="w-full h-10 rounded-xl border border-slate-200 dark:border-[#2d2d2d] bg-slate-50/70 dark:bg-[#141414] px-3 text-sm text-slate-900 dark:text-[#F8F8F8]"
                    />
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[13px] font-medium text-slate-700 dark:text-[#CFCFCF] mb-1.5">
                    Venue / Location
                  </label>
                  <input
                    type="text"
                    value={meta.venue}
                    onChange={(e) => onChange({ venue: e.target.value })}
                    placeholder="e.g. CCE Computing Lab 3 / Sigma Auditorium"
                    className="w-full h-10 rounded-xl border border-slate-200 dark:border-[#2d2d2d] bg-slate-50/70 dark:bg-[#141414] px-3 text-sm text-slate-900 dark:text-[#F8F8F8]"
                  />
                </div>

                {meta.mode !== "Offline" && (
                  <div>
                    <label className="block text-[13px] font-medium text-slate-700 dark:text-[#CFCFCF] mb-1.5">
                      Online Meeting Link
                    </label>
                    <input
                      type="url"
                      value={meta.meetingUrl}
                      onChange={(e) => onChange({ meetingUrl: e.target.value })}
                      placeholder="https://meet.google.com/..."
                      className="w-full h-10 rounded-xl border border-slate-200 dark:border-[#2d2d2d] bg-slate-50/70 dark:bg-[#141414] px-3 text-sm text-slate-900 dark:text-[#F8F8F8]"
                    />
                  </div>
                )}
              </div>

              <div>
                <label className="block text-[13px] font-medium text-slate-700 dark:text-[#CFCFCF] mb-1.5">
                  Short Description
                </label>
                <input
                  type="text"
                  maxLength={220}
                  value={meta.shortDescription}
                  onChange={(e) => onChange({ shortDescription: e.target.value })}
                  placeholder="Concise summary shown in event listings"
                  className="w-full h-10 rounded-xl border border-slate-200 dark:border-[#2d2d2d] bg-slate-50/70 dark:bg-[#141414] px-3 text-sm text-slate-900 dark:text-[#F8F8F8]"
                />
              </div>

              <div>
                <label className="block text-[13px] font-medium text-slate-700 dark:text-[#CFCFCF] mb-1.5">
                  Detailed Event Overview
                </label>
                <textarea
                  rows={3}
                  value={meta.detailedDescription}
                  onChange={(e) => onChange({ detailedDescription: e.target.value })}
                  placeholder="Complete event details, agenda, keynote topics, and prerequisites..."
                  className="w-full rounded-xl border border-slate-200 dark:border-[#2d2d2d] bg-slate-50/70 dark:bg-[#141414] p-3 text-sm text-slate-900 dark:text-[#F8F8F8] resize-y"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[13px] font-medium text-slate-700 dark:text-[#CFCFCF] mb-1.5">
                    Coordinator Name
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Dr. Priya"
                    value={meta.contactPerson}
                    onChange={(e) => onChange({ contactPerson: e.target.value })}
                    className="w-full h-10 text-sm px-3 rounded-xl border border-slate-200 dark:border-[#2d2d2d] bg-slate-50/70 dark:bg-[#141414]"
                  />
                </div>
                <div>
                  <label className="block text-[13px] font-medium text-slate-700 dark:text-[#CFCFCF] mb-1.5">
                    Contact Email
                  </label>
                  <input
                    type="email"
                    placeholder="cce.events@sairam.edu.in"
                    value={meta.contactEmail}
                    onChange={(e) => onChange({ contactEmail: e.target.value })}
                    className="w-full h-10 text-sm px-3 rounded-xl border border-slate-200 dark:border-[#2d2d2d] bg-slate-50/70 dark:bg-[#141414]"
                  />
                </div>
                <div>
                  <label className="block text-[13px] font-medium text-slate-700 dark:text-[#CFCFCF] mb-1.5">
                    Contact Phone
                  </label>
                  <input
                    type="tel"
                    placeholder="+91 98400 12345"
                    value={meta.contactPhone}
                    onChange={(e) => onChange({ contactPhone: e.target.value })}
                    className="w-full h-10 text-sm px-3 rounded-xl border border-slate-200 dark:border-[#2d2d2d] bg-slate-50/70 dark:bg-[#141414]"
                  />
                </div>
              </div>
            </div>

            {/* B. Schedule */}
            <div className="space-y-3 pt-1">
              <h4 className="text-[13px] font-semibold text-slate-900 dark:text-[#F8F8F8] border-b border-slate-100 dark:border-[#262626] pb-1.5">
                B. Schedule
              </h4>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
                <div className="rounded-xl border border-slate-200 dark:border-[#2a2a2a] bg-slate-50/60 dark:bg-[#141414] p-3.5 space-y-3">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
                    Event Duration
                  </span>
                  <div className="space-y-2.5">
                    <div>
                      <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Event Starts *</label>
                      <div className="flex gap-2">
                        <input
                          type="date"
                          value={meta.eventStartDate}
                          onChange={(e) => onChange({ eventStartDate: e.target.value })}
                          className="flex-1 h-9 rounded-lg border border-slate-200 dark:border-[#2d2d2d] bg-white dark:bg-[#181818] px-2.5 text-sm"
                        />
                        <input
                          type="time"
                          value={meta.eventStartTime}
                          onChange={(e) => onChange({ eventStartTime: e.target.value })}
                          className="w-28 h-9 rounded-lg border border-slate-200 dark:border-[#2d2d2d] bg-white dark:bg-[#181818] px-2 text-sm"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Event Ends *</label>
                      <div className="flex gap-2">
                        <input
                          type="date"
                          value={meta.eventEndDate}
                          onChange={(e) => onChange({ eventEndDate: e.target.value })}
                          className="flex-1 h-9 rounded-lg border border-slate-200 dark:border-[#2d2d2d] bg-white dark:bg-[#181818] px-2.5 text-sm"
                        />
                        <input
                          type="time"
                          value={meta.eventEndTime}
                          onChange={(e) => onChange({ eventEndTime: e.target.value })}
                          className="w-28 h-9 rounded-lg border border-slate-200 dark:border-[#2d2d2d] bg-white dark:bg-[#181818] px-2 text-sm"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 dark:border-[#2a2a2a] bg-slate-50/60 dark:bg-[#141414] p-3.5 space-y-3">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
                    Registration Window
                  </span>
                  <div className="space-y-2.5">
                    <div>
                      <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Registration Opens *</label>
                      <div className="flex gap-2">
                        <input
                          type="date"
                          value={meta.regStartDate}
                          onChange={(e) => onChange({ regStartDate: e.target.value })}
                          className="flex-1 h-9 rounded-lg border border-slate-200 dark:border-[#2d2d2d] bg-white dark:bg-[#181818] px-2.5 text-sm"
                        />
                        <input
                          type="time"
                          value={meta.regStartTime}
                          onChange={(e) => onChange({ regStartTime: e.target.value })}
                          className="w-28 h-9 rounded-lg border border-slate-200 dark:border-[#2d2d2d] bg-white dark:bg-[#181818] px-2 text-sm"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Registration Closes *</label>
                      <div className="flex gap-2">
                        <input
                          type="date"
                          value={meta.regDeadlineDate}
                          onChange={(e) => onChange({ regDeadlineDate: e.target.value })}
                          className="flex-1 h-9 rounded-lg border border-slate-200 dark:border-[#2d2d2d] bg-white dark:bg-[#181818] px-2.5 text-sm"
                        />
                        <input
                          type="time"
                          value={meta.regDeadlineTime}
                          onChange={(e) => onChange({ regDeadlineTime: e.target.value })}
                          className="w-28 h-9 rounded-lg border border-slate-200 dark:border-[#2d2d2d] bg-white dark:bg-[#181818] px-2 text-sm"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* C. Academic Configuration */}
            <div className="space-y-3 pt-1">
              <h4 className="text-[13px] font-semibold text-slate-900 dark:text-[#F8F8F8] border-b border-slate-100 dark:border-[#262626] pb-1.5">
                C. Academic Configuration
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[13px] font-medium text-slate-700 dark:text-[#CFCFCF] mb-1.5">
                    Academic Year
                  </label>
                  <input
                    type="text"
                    value={meta.academicYear}
                    onChange={(e) => onChange({ academicYear: e.target.value })}
                    placeholder="2025-2026"
                    className="w-full h-10 rounded-xl border border-slate-200 dark:border-[#2d2d2d] bg-slate-50/70 dark:bg-[#141414] px-3 text-sm text-slate-900 dark:text-[#F8F8F8]"
                  />
                </div>
                <div>
                  <label className="block text-[13px] font-medium text-slate-700 dark:text-[#CFCFCF] mb-1.5">
                    Semester
                  </label>
                  <select
                    value={meta.semesterId}
                    onChange={(e) => onChange({ semesterId: e.target.value })}
                    className="w-full h-10 rounded-xl border border-slate-200 dark:border-[#2d2d2d] bg-slate-50/70 dark:bg-[#141414] px-3 text-sm text-slate-900 dark:text-[#F8F8F8]"
                  >
                    <option value="">All Semesters</option>
                    {semesters.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.display_name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {/* E. Rules & Guidelines */}
            <div className="space-y-3 pt-1">
              <h4 className="text-[13px] font-semibold text-slate-900 dark:text-[#F8F8F8] border-b border-slate-100 dark:border-[#262626] pb-1.5">
                E. Rules &amp; Guidelines
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[13px] font-medium text-slate-700 dark:text-[#CFCFCF] mb-1.5">
                    Student Instructions &amp; Prerequisites
                  </label>
                  <textarea
                    rows={2}
                    value={meta.instructions}
                    onChange={(e) => onChange({ instructions: e.target.value })}
                    placeholder="e.g. Carry college ID card and laptop..."
                    className="w-full text-sm px-3 py-2 rounded-xl border border-slate-200 dark:border-[#2d2d2d] bg-slate-50/70 dark:bg-[#141414]"
                  />
                </div>
                <div>
                  <label className="block text-[13px] font-medium text-slate-700 dark:text-[#CFCFCF] mb-1.5">
                    Terms &amp; Conditions
                  </label>
                  <textarea
                    rows={2}
                    value={meta.termsConditions}
                    onChange={(e) => onChange({ termsConditions: e.target.value })}
                    placeholder="e.g. Mandatory attendance for registered teams..."
                    className="w-full text-sm px-3 py-2 rounded-xl border border-slate-200 dark:border-[#2d2d2d] bg-slate-50/70 dark:bg-[#141414]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[13px] font-medium text-slate-700 dark:text-[#CFCFCF] mb-1.5">
                    Student Form Presentation
                  </label>
                  <select
                    value={layoutMode}
                    onChange={(e) => onChangeLayoutMode(e.target.value as FormLayoutMode)}
                    className="w-full h-10 text-sm px-3 rounded-xl border border-slate-200 dark:border-[#2d2d2d] bg-slate-50/70 dark:bg-[#141414]"
                  >
                    <option value="single_page">Single-Page Continuous Form</option>
                    <option value="multi_step">Section-by-Section Navigation (Next / Back)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[13px] font-medium text-slate-700 dark:text-[#CFCFCF] mb-1.5">
                    Registration Capacity Limit
                  </label>
                  <input
                    type="number"
                    min={1}
                    placeholder="Leave blank for unlimited"
                    value={meta.registrationCapacity}
                    onChange={(e) => onChange({ registrationCapacity: e.target.value })}
                    className="w-full h-10 text-sm px-3 rounded-xl border border-slate-200 dark:border-[#2d2d2d] bg-slate-50/70 dark:bg-[#141414]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                <label className="flex items-center gap-2.5 p-3 rounded-xl border border-slate-200 dark:border-[#2a2a2a] bg-slate-50/50 dark:bg-[#141414] cursor-pointer text-[13px]">
                  <input
                    type="checkbox"
                    checked={!meta.allowMultipleResponses}
                    onChange={(e) => onChange({ allowMultipleResponses: !e.target.checked })}
                    className="rounded text-[#337418]"
                  />
                  <span className="font-medium text-slate-800 dark:text-slate-200">Limit to 1 response per student</span>
                </label>
                <label className="flex items-center gap-2.5 p-3 rounded-xl border border-slate-200 dark:border-[#2a2a2a] bg-slate-50/50 dark:bg-[#141414] cursor-pointer text-[13px]">
                  <input
                    type="checkbox"
                    checked={meta.allowEditSubmission}
                    onChange={(e) => onChange({ allowEditSubmission: e.target.checked })}
                    className="rounded text-[#337418]"
                  />
                  <span className="font-medium text-slate-800 dark:text-slate-200">Allow editing after submit</span>
                </label>
                <label className="flex items-center gap-2.5 p-3 rounded-xl border border-slate-200 dark:border-[#2a2a2a] bg-slate-50/50 dark:bg-[#141414] cursor-pointer text-[13px]">
                  <input
                    type="checkbox"
                    checked={meta.closeAfterDeadline}
                    onChange={(e) => onChange({ closeAfterDeadline: e.target.checked })}
                    className="rounded text-[#337418]"
                  />
                  <span className="font-medium text-slate-800 dark:text-slate-200">Auto-close on registration deadline</span>
                </label>
                <label className="flex items-center gap-2.5 p-3 rounded-xl border border-slate-200 dark:border-[#2a2a2a] bg-slate-50/50 dark:bg-[#141414] cursor-pointer text-[13px]">
                  <input
                    type="checkbox"
                    checked={meta.isRegistrationEnabled}
                    onChange={(e) => onChange({ isRegistrationEnabled: e.target.checked })}
                    className="rounded text-[#337418]"
                  />
                  <span className="font-medium text-slate-800 dark:text-slate-200">Registration active</span>
                </label>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* =================================================================== */}
      {/* CARD 2: POSTER, GALLERY & GOOGLE DRIVE ATTACHMENTS                  */}
      {/* =================================================================== */}
      <div
        ref={panelRefs?.media}
        className={`bg-white dark:bg-[#181818] border border-slate-200 dark:border-[#2d2d2d] shadow-xs overflow-hidden transition-all ${radiusClass}`}
      >
        <button
          type="button"
          onClick={() => onTogglePanel("media")}
          className="w-full px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-slate-50/70 dark:hover:bg-[#202020]/60 transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-7 h-7 rounded-lg bg-emerald-600 text-white flex items-center justify-center shrink-0">
              <ImageIcon className="w-3.5 h-3.5" />
            </span>
            <div className="min-w-0">
              <h3 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-[#F5F5F5]">
                Event Poster, Gallery &amp; Attachments
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-[#A3A3A3] truncate">
                {meta.posterUrl ? "Poster attached" : "No poster"} &bull; {meta.galleryImages.length} gallery image(s) &bull;{" "}
                {meta.attachments.length} PDF/document attachment(s) (Google Drive)
              </p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 dark:text-slate-400 shrink-0">
            <span>{openPanels.media ? "Collapse" : "Configure"}</span>
            {openPanels.media ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </span>
        </button>

        {openPanels.media && (
          <div className="px-5 pb-5 pt-2 border-t border-slate-100 dark:border-[#262626] space-y-4">
            {/* Primary Event Poster / Banner */}
            <div className="p-3.5 rounded-xl border border-slate-200 dark:border-[#2a2a2a] bg-slate-50/60 dark:bg-[#141414] space-y-2">
              <span className="text-xs font-bold text-slate-800 dark:text-[#F5F5F5] block">
                Primary Event Poster / Hero Banner
              </span>
              <div className="flex flex-col sm:flex-row gap-3 items-start">
                <div className="flex-1 w-full space-y-1.5">
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handlePosterUpload}
                    disabled={uploadingPoster}
                    className="w-full text-xs text-slate-500 file:mr-2 file:py-1.5 file:px-3 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-blue-50 file:text-blue-700 dark:file:bg-[#252525] dark:file:text-[#5DD62C] cursor-pointer"
                  />
                  <input
                    type="url"
                    placeholder="Or paste direct image URL (https://...)"
                    value={meta.posterUrl}
                    onChange={(e) => onChange({ posterUrl: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 dark:border-[#2d2d2d] bg-white dark:bg-[#181818] px-3 py-1.5 text-xs"
                  />
                </div>
                {meta.posterUrl && (
                  <div className="relative w-28 h-16 rounded-xl border border-slate-200 dark:border-[#2d2d2d] overflow-hidden bg-slate-100 shrink-0">
                    <img
                      src={resolveEventAssetUrl(meta.posterUrl, authToken)}
                      alt="Event poster preview"
                      className="w-full h-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => onChange({ posterUrl: "" })}
                      className="absolute top-1 right-1 bg-black/70 text-white rounded-full w-4 h-4 flex items-center justify-center text-[10px] cursor-pointer"
                      title="Remove poster"
                    >
                      ✕
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Gallery Images */}
            <div className="p-3.5 rounded-xl border border-slate-200 dark:border-[#2a2a2a] bg-slate-50/60 dark:bg-[#141414] space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-800 dark:text-[#F5F5F5]">Event Image Gallery</span>
                <span className="text-[11px] text-slate-400">{meta.galleryImages.length} image(s)</span>
              </div>
              <input
                type="file"
                accept="image/*"
                onChange={handleGalleryUpload}
                disabled={uploadingPoster}
                className="w-full text-xs text-slate-500 file:mr-2 file:py-1.5 file:px-3 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-blue-50 file:text-blue-700 dark:file:bg-[#252525] dark:file:text-[#5DD62C] cursor-pointer"
              />
              <div className="flex gap-2">
                <input
                  type="url"
                  placeholder="Add gallery image URL (https://...)"
                  value={newGalleryUrl}
                  onChange={(e) => setNewGalleryUrl(e.target.value)}
                  className="flex-1 rounded-xl border border-slate-200 dark:border-[#2d2d2d] bg-white dark:bg-[#181818] px-3 py-1.5 text-xs"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (newGalleryUrl.trim()) {
                      onChange({ galleryImages: [...meta.galleryImages, newGalleryUrl.trim()] });
                      setNewGalleryUrl("");
                    }
                  }}
                  className="px-3 py-1.5 text-xs font-semibold rounded-xl bg-blue-600 dark:bg-[#5DD62C] text-white dark:text-black cursor-pointer"
                >
                  + Add
                </button>
              </div>
              {meta.galleryImages.length > 0 && (
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 pt-1">
                  {meta.galleryImages.map((img, idx) => (
                    <div key={idx} className="relative group rounded-xl overflow-hidden border border-slate-200 dark:border-[#2d2d2d] aspect-video">
                      <img src={resolveEventAssetUrl(img, authToken)} alt={`Gallery ${idx + 1}`} className="w-full h-full object-cover" />
                      <button
                        type="button"
                        onClick={() => onChange({ galleryImages: meta.galleryImages.filter((_, i) => i !== idx) })}
                        className="absolute top-1 right-1 bg-black/70 text-white rounded-full w-5 h-5 flex items-center justify-center text-xs cursor-pointer"
                      >
                        ✕
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* PDF Guidelines / Attachments */}
            <div className="p-3.5 rounded-xl border border-slate-200 dark:border-[#2a2a2a] bg-slate-50/60 dark:bg-[#141414] space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-800 dark:text-[#F5F5F5]">
                  PDF Guidelines / Rulebook Attachments
                </span>
                <span className="text-[11px] text-slate-400">{meta.attachments.length} file(s)</span>
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  placeholder="Document Title (e.g. Rulebook PDF)"
                  value={newDocName}
                  onChange={(e) => setNewDocName(e.target.value)}
                  className="flex-1 rounded-xl border border-slate-200 dark:border-[#2d2d2d] bg-white dark:bg-[#181818] px-3 py-1.5 text-xs"
                />
                <input
                  type="url"
                  placeholder="URL (https://...)"
                  value={newDocUrl}
                  onChange={(e) => setNewDocUrl(e.target.value)}
                  className="flex-1 rounded-xl border border-slate-200 dark:border-[#2d2d2d] bg-white dark:bg-[#181818] px-3 py-1.5 text-xs"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (newDocName.trim() && newDocUrl.trim()) {
                      onChange({
                        attachments: [
                          ...meta.attachments,
                          { name: newDocName.trim(), url: newDocUrl.trim(), type: "application/pdf" },
                        ],
                      });
                      setNewDocName("");
                      setNewDocUrl("");
                    }
                  }}
                  className="px-3 py-1.5 text-xs font-semibold rounded-xl bg-slate-200 dark:bg-[#292929] cursor-pointer"
                >
                  + Add Link
                </button>
              </div>
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Or upload PDF/DOC file to Google Drive:</label>
                <input
                  type="file"
                  accept=".pdf,.doc,.docx"
                  onChange={handleDocUpload}
                  disabled={uploadingDoc}
                  className="w-full text-xs text-slate-500 file:mr-2 file:py-1.5 file:px-3 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-blue-50 file:text-blue-700 dark:file:bg-[#252525] dark:file:text-[#5DD62C] cursor-pointer"
                />
                {uploadingDoc && <span className="text-[11px] text-blue-500 mt-1 block">Uploading to Google Drive...</span>}
              </div>
              {meta.attachments.length > 0 && (
                <div className="space-y-1.5 pt-1">
                  {meta.attachments.map((doc, idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between p-2 rounded-lg bg-white dark:bg-[#181818] border border-slate-200 dark:border-[#2d2d2d] text-xs"
                    >
                      <span className="font-semibold text-slate-800 dark:text-slate-200 truncate">📄 {doc.name}</span>
                      <button
                        type="button"
                        onClick={() => onChange({ attachments: meta.attachments.filter((_, i) => i !== idx) })}
                        className="text-slate-400 hover:text-rose-500 text-xs px-2 cursor-pointer"
                      >
                        ✕
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* =================================================================== */}
      {/* CARD 3: TARGET AUDIENCE SELECTION (ALL 61 / MENTOR MENTEES)         */}
      {/* =================================================================== */}
      <div
        ref={panelRefs?.audience}
        className={`bg-white dark:bg-[#181818] border border-slate-200 dark:border-[#2d2d2d] shadow-xs overflow-hidden transition-all ${radiusClass}`}
      >
        <button
          type="button"
          onClick={() => onTogglePanel("audience")}
          className="w-full px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-slate-50/70 dark:hover:bg-[#202020]/60 transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-7 h-7 rounded-lg bg-indigo-600 text-white flex items-center justify-center shrink-0">
              <Users className="w-3.5 h-3.5" />
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h3 className="pgpa-h3 text-slate-900 dark:text-[#F8F8F8]">
                  D. Target Audience
                </h3>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300">
                  {selectedAudienceOption.title} ({recipientCount} Students)
                </span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-[#A3A3A3] truncate">
                Live database counts for all enrolled students and mentor cohorts
              </p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 dark:text-slate-400 shrink-0">
            <span>{openPanels.audience ? "Collapse" : "Select Cohort"}</span>
            {openPanels.audience ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </span>
        </button>

        {openPanels.audience && (
          <div className="px-5 pb-5 pt-3 border-t border-slate-100 dark:border-[#262626] space-y-3">
            {loadingAudience && (
              <p className="text-[11px] font-semibold text-blue-600 dark:text-[#5DD62C] animate-pulse">
                Syncing live mentor mentee counts...
              </p>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {audienceOptions.map((aud) => {
                const isSelected = meta.selectedAudienceId === aud.id;
                return (
                  <label
                    key={aud.id}
                    className={`p-3.5 rounded-xl border transition-all cursor-pointer flex items-start justify-between gap-3 ${
                      isSelected
                        ? "border-blue-500 dark:border-[#5DD62C] bg-blue-50/40 dark:bg-[#5DD62C]/10 ring-1 ring-blue-500/20"
                        : "border-slate-200 dark:border-[#292929] bg-slate-50/40 dark:bg-[#141414] hover:border-slate-300"
                    }`}
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <input
                        type="radio"
                        name="unifiedAudienceCard"
                        value={aud.id}
                        checked={isSelected}
                        onChange={() =>
                          onChange({
                            selectedAudienceId: aud.id,
                            audienceType: aud.id === "all" ? "all" : "custom",
                          })
                        }
                        className="mt-1 text-blue-600 shrink-0"
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-900 dark:text-[#F5F5F5]">{aud.title}</p>
                        {aud.subtitle && (
                          <p className="text-[11px] font-medium text-blue-600 dark:text-[#5DD62C] mt-0.5 truncate">
                            {aud.subtitle}
                          </p>
                        )}
                        <p className="text-[11px] text-slate-500 dark:text-[#A3A3A3] mt-1 leading-snug">
                          {aud.description}
                        </p>
                      </div>
                    </div>
                    <span
                      className={`shrink-0 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        isSelected
                          ? "bg-blue-600 dark:bg-[#5DD62C] text-white dark:text-black"
                          : "bg-slate-200/70 dark:bg-[#252525] text-slate-700 dark:text-slate-300"
                      }`}
                    >
                      {aud.student_count} Students
                    </span>
                  </label>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* =================================================================== */}
      {/* CARD 4: INTEGRATED STUDENT IN-APP NOTIFICATIONS                     */}
      {/* =================================================================== */}
      <div
        ref={panelRefs?.notifications}
        className={`bg-white dark:bg-[#181818] border border-slate-200 dark:border-[#2d2d2d] shadow-xs overflow-hidden transition-all ${radiusClass}`}
      >
        <div
          onClick={() => onTogglePanel("notifications")}
          className="w-full px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-slate-50/70 dark:hover:bg-[#202020]/60 transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-7 h-7 rounded-lg bg-amber-500 text-white flex items-center justify-center shrink-0">
              <Bell className="w-3.5 h-3.5" />
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="pgpa-h3 text-slate-900 dark:text-[#F8F8F8]">
                  F. Student Notifications
                </h3>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-xs font-medium ${
                    meta.notifyStudents
                      ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-[#5DD62C]"
                      : "bg-slate-100 text-slate-500 dark:bg-[#252525] dark:text-slate-400"
                  }`}
                >
                  {meta.notifyStudents ? `Active • ${recipientCount} Students` : "Off"}
                </span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-[#A3A3A3] truncate">
                Notify eligible students inside the CCE PGPA portal when publishing this event
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0" onClick={(e) => e.stopPropagation()}>
            <label className="relative inline-flex items-center cursor-pointer select-none">
              <input
                type="checkbox"
                checked={meta.notifyStudents}
                onChange={(e) => {
                  const enabled = e.target.checked;
                  onChange({ notifyStudents: enabled });
                  if (enabled && !openPanels.notifications) {
                    onTogglePanel("notifications");
                  }
                }}
                className="sr-only peer"
              />
              <div className="w-10 h-5 bg-slate-200 rounded-full peer dark:bg-neutral-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-blue-600 dark:peer-checked:bg-[#5DD62C]" />
            </label>
            <button
              type="button"
              onClick={() => onTogglePanel("notifications")}
              className="text-xs font-semibold text-slate-500 dark:text-slate-400 cursor-pointer"
            >
              {openPanels.notifications ? "▴" : "▾"}
            </button>
          </div>
        </div>

        {openPanels.notifications && (
          <div className="px-5 pb-5 pt-3 border-t border-slate-100 dark:border-[#262626] space-y-3.5">
            {!meta.notifyStudents ? (
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#141414] border border-dashed border-slate-300 dark:border-[#2d2d2d] flex items-center justify-between gap-3 text-xs">
                <span className="text-slate-600 dark:text-slate-300">
                  Enable notifications above to dispatch an announcement to{" "}
                  <strong>{selectedAudienceOption.title}</strong> when publishing.
                </span>
                <button
                  type="button"
                  onClick={() => onChange({ notifyStudents: true })}
                  className="px-3 py-1.5 rounded-xl bg-blue-600 dark:bg-[#5DD62C] text-white dark:text-black font-semibold shrink-0 cursor-pointer"
                >
                  Enable Notifications
                </button>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-semibold text-slate-700 dark:text-[#D4D4D4] mb-1">
                      Notification Title <span className="text-slate-400 font-normal">(Defaults to Event Title)</span>
                    </label>
                    <input
                      type="text"
                      value={meta.notificationTitle}
                      onChange={(e) => onChange({ notificationTitle: e.target.value })}
                      placeholder={meta.title ? `New Event: ${meta.title}` : "e.g. Workshop Registration Open"}
                      className="w-full rounded-xl border border-slate-200 dark:border-[#2d2d2d] bg-slate-50/70 dark:bg-[#141414] px-3 py-2 text-xs"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-semibold text-slate-700 dark:text-[#D4D4D4] mb-1">
                      Notification Message <span className="text-slate-400 font-normal">(Defaults to Short Description)</span>
                    </label>
                    <textarea
                      rows={2}
                      value={meta.notificationMessage}
                      onChange={(e) => onChange({ notificationMessage: e.target.value })}
                      placeholder={
                        meta.shortDescription ||
                        "Registration is now open! Tap to review guidelines and submit your form."
                      }
                      className="w-full rounded-xl border border-slate-200 dark:border-[#2d2d2d] bg-slate-50/70 dark:bg-[#141414] px-3 py-2 text-xs resize-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 dark:text-[#D4D4D4] mb-1">
                      Priority Level
                    </label>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(["normal", "important", "urgent"] as const).map((p) => (
                        <button
                          key={p}
                          type="button"
                          onClick={() => onChange({ notificationPriority: p })}
                          className={`py-2 px-2 rounded-xl border text-xs capitalize cursor-pointer ${
                            meta.notificationPriority === p
                              ? "border-blue-600 dark:border-[#5DD62C] bg-blue-50 dark:bg-[#5DD62C]/10 font-bold text-slate-900 dark:text-white"
                              : "border-slate-200 dark:border-[#2d2d2d] text-slate-500"
                          }`}
                        >
                          {p}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 dark:text-[#D4D4D4] mb-1">
                      Display Mode
                    </label>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => onChange({ notificationDisplayMode: "bell_only" })}
                        className={`inline-flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl border text-xs cursor-pointer transition-colors ${
                          meta.notificationDisplayMode === "bell_only"
                            ? "border-blue-600 dark:border-[#5DD62C] bg-blue-50 dark:bg-[#5DD62C]/10 font-bold text-slate-900 dark:text-white"
                            : "border-slate-200 dark:border-[#2d2d2d] text-slate-500 dark:text-slate-400"
                        }`}
                      >
                        <Bell className="w-3.5 h-3.5" />
                        <span>Bell Only</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onChange({ notificationDisplayMode: "both" })}
                        className={`inline-flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl border text-xs cursor-pointer transition-colors ${
                          meta.notificationDisplayMode === "both"
                            ? "border-blue-600 dark:border-[#5DD62C] bg-blue-50 dark:bg-[#5DD62C]/10 font-bold text-slate-900 dark:text-white"
                            : "border-slate-200 dark:border-[#2d2d2d] text-slate-500 dark:text-slate-400"
                        }`}
                      >
                        <Smartphone className="w-3.5 h-3.5" />
                        <span>Popup + Bell</span>
                      </button>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 dark:text-[#D4D4D4] mb-1">
                      CTA Button Label
                    </label>
                    <input
                      type="text"
                      value={meta.notificationCtaLabel}
                      onChange={(e) => onChange({ notificationCtaLabel: e.target.value })}
                      placeholder="Register Now"
                      className="w-full rounded-xl border border-slate-200 dark:border-[#2d2d2d] bg-slate-50/70 dark:bg-[#141414] px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 dark:text-[#D4D4D4] mb-1">
                      Linked Student Route
                    </label>
                    <div className="w-full rounded-xl border border-slate-200 dark:border-[#2d2d2d] bg-slate-100/70 dark:bg-[#121212] px-3 py-2 text-[11px] font-mono text-slate-500 truncate">
                      /student?tab=events&amp;eventId={eventId ? eventId.slice(0, 8) + "…" : "new"}
                    </div>
                  </div>
                </div>

                <div className="p-3 rounded-xl border border-slate-200 dark:border-[#2a2a2a] bg-slate-50/50 dark:bg-[#141414] space-y-2">
                  <span className="text-[11px] font-bold text-slate-700 dark:text-slate-200 block">
                    Publication Timing
                  </span>
                  <div className="flex flex-wrap gap-4 text-xs">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="radio"
                        name="unifiedNotifTiming"
                        checked={meta.notificationTiming === "with_event"}
                        onChange={() => onChange({ notificationTiming: "with_event" })}
                      />
                      <span>Publish immediately with event</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="radio"
                        name="unifiedNotifTiming"
                        checked={meta.notificationTiming === "scheduled"}
                        onChange={() => onChange({ notificationTiming: "scheduled" })}
                      />
                      <span>Schedule for future date/time</span>
                    </label>
                  </div>
                  {meta.notificationTiming === "scheduled" && (
                    <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-200/60 dark:border-[#292929]">
                      <input
                        type="date"
                        value={meta.notificationScheduledDate}
                        onChange={(e) => onChange({ notificationScheduledDate: e.target.value })}
                        className="rounded-lg border border-slate-200 dark:border-[#2d2d2d] bg-white dark:bg-[#181818] px-2.5 py-1.5 text-xs"
                      />
                      <input
                        type="time"
                        value={meta.notificationScheduledTime}
                        onChange={(e) => onChange({ notificationScheduledTime: e.target.value })}
                        className="rounded-lg border border-slate-200 dark:border-[#2d2d2d] bg-white dark:bg-[#181818] px-2.5 py-1.5 text-xs"
                      />
                    </div>
                  )}
                </div>

                {isEdit && (
                  <div className="p-3 rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/50 dark:bg-amber-950/20 space-y-2">
                    <label className="flex items-center justify-between gap-2 text-xs cursor-pointer">
                      <div>
                        <span className="font-bold text-amber-900 dark:text-amber-200 block">
                          📢 Re-notify students about this edit
                        </span>
                        <span className="text-[11px] text-amber-700 dark:text-amber-300/80">
                          Leave unchecked to avoid sending duplicate announcements when editing details.
                        </span>
                      </div>
                      <input
                        type="checkbox"
                        checked={meta.sendUpdateNotification}
                        onChange={(e) => onChange({ sendUpdateNotification: e.target.checked })}
                        className="rounded text-amber-600"
                      />
                    </label>
                    {meta.sendUpdateNotification && (
                      <textarea
                        rows={2}
                        value={meta.updateMessage}
                        onChange={(e) => onChange({ updateMessage: e.target.value })}
                        placeholder="Describe what changed (e.g. Updated venue to Sigma Auditorium)."
                        className="w-full rounded-xl border border-amber-300 dark:border-amber-800 bg-white dark:bg-[#181818] p-2 text-xs"
                      />
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
