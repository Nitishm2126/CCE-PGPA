"use client";

import React, { useState, useMemo, useEffect, useRef } from "react";
import {
  EventFormField,
  FormFieldType,
  FormFieldOption,
  EventItem,
  EventCreateRequest,
  FormSection,
  FormSettings,
  ConditionalRule,
  RatingConfig,
  RepeatableConfig,
  FormLayoutMode,
  EventTemplate,
  EventAudienceOption,
} from "@/types/events";
import { SemesterResponse } from "@/types/achievement";
import { api, getStoredToken } from "@/lib/api-client";
import { useTheme } from "@/lib/theme-context";
import { eventsApi, resolveEventAssetUrl } from "@/lib/events-api";
import {
  AlertTriangle,
  AlignLeft,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  BookmarkPlus,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Eye,
  FileDown,
  GitBranch,
  Image as ImageIcon,
  LayoutTemplate,
  Monitor,
  Palette,
  PenLine,
  Plus,
  PlusCircle,
  Rocket,
  RotateCcw,
  Rows3,
  Save,
  SlidersHorizontal,
  Smartphone,
  Trash2,
  Type,
  Video,
  X,
} from "lucide-react";
import { EventTemplatesLibraryModal } from "@/components/events/EventTemplatesLibraryModal";
import { DynamicStudentFormRenderer } from "@/components/events/DynamicStudentFormRenderer";
import { FormThemeCustomizer } from "@/components/events/FormThemeCustomizer";
import { FormImportQuestionsModal } from "@/components/events/FormImportQuestionsModal";
import { GoogleFormsFieldCard } from "@/components/events/GoogleFormsFieldCard";
import {
  EventMetadataCanvasCards,
  MetadataPanelKey,
  UnifiedEventMetaState,
} from "@/components/events/EventMetadataCanvasCards";
import {
  DEFAULT_FORM_THEME,
  generateUniqueId,
  getDefaultEventDates,
  getResolvedTheme,
  getFontFamilyCss,
  getRadiusClass,
  localDateTimeToUtcIso,
  parseVideoEmbedUrl,
  sanitizeRichHtml,
  utcIsoToLocalDateAndTime,
} from "@/lib/form-utils";

interface EventFormBuilderProps {
  event?: EventItem | null;
  semesters?: SemesterResponse[];
  initialFields?: EventFormField[];
  initialSections?: FormSection[];
  initialFormSettings?: FormSettings | null;
  onSaved?: (savedEvent?: EventItem) => void;
  onBack?: () => void;
  onSwitchEvent?: (nextEvent: EventItem) => void;
}

const LAYOUT_TYPES = [
  "title_block",
  "heading",
  "subheading",
  "description",
  "rich_text_block",
  "divider",
  "page_break",
  "info",
  "info_card",
  "image_block",
  "video_block",
  "pdf_link",
  "notice",
];
const CHOICE_TYPES = ["dropdown", "radio", "checkbox", "multi_select", "poll"];
const UPLOAD_TYPES = ["file", "pdf_upload", "document_upload", "image_upload", "gallery_upload", "camera_capture", "geo_photo"];
const RATING_TYPES = ["star_rating", "numeric_rating", "satisfaction_rating", "difficulty_rating", "custom_scale"];

function buildDefaultBlock(
  type: FormFieldType,
  sectionId: string,
  orderIndex: number,
  totalCount: number,
  eventInfoContext?: {
    title?: string;
    venue?: string;
    mode?: string;
    eventStartDate?: string;
    eventStartTime?: string;
    instructions?: string;
  }
): EventFormField {
  const newId = `field_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
  const newKey = `f_${type}_${totalCount + 1}_${Math.random().toString(36).substring(2, 4)}`;

  const labelMap: Record<string, string> = {
    title_block: "Untitled Section Title",
    heading: "Untitled Heading",
    description: "Instructions for Participants",
    rich_text_block: "Important Notes & Details",
    info_card: "Event Information & Key Details",
    image_block: "Event Visual / Poster",
    video_block: "Reference Video",
    divider: "Divider",
    text: "Untitled Question",
    textarea: "Detailed Response",
    radio: "Multiple Choice Question",
    checkbox: "Checkbox Question",
    dropdown: "Dropdown Question",
    yes_no: "Yes / No Question",
    poll: "Quick Student Poll",
    number: "Numeric Answer",
    email: "Email Address",
    phone: "Phone Number",
    date: "Select Date",
    time: "Select Time",
    datetime: "Date & Time",
    file: "Upload File",
    image_upload: "Upload Image",
    numeric_rating: "Linear Scale",
    star_rating: "Rating",
  };

  const defaultOptions: FormFieldOption[] = CHOICE_TYPES.includes(type)
    ? [
      { label: "Option 1", value: "option_1" },
      { label: "Option 2", value: "option_2" },
    ]
    : [];

  let defaultRatingConfig: RatingConfig | undefined;
  if (type === "star_rating") {
    defaultRatingConfig = { max_rating: 5, min_label: "Poor", max_label: "Excellent", scale_type: "stars" };
  } else if (type === "numeric_rating" || type === "custom_scale") {
    defaultRatingConfig = { min_rating: 1, max_rating: 5, min_label: "Low", max_label: "High", scale_type: "numbers" };
  } else if (type === "satisfaction_rating") {
    defaultRatingConfig = { options: ["Poor", "Fair", "Good", "Very Good", "Excellent"], scale_type: "labels" };
  } else if (type === "difficulty_rating") {
    defaultRatingConfig = { options: ["Beginner", "Intermediate", "Advanced"], scale_type: "labels" };
  }

  let defaultRepeatable: RepeatableConfig | undefined;
  if (type === "repeatable_group") {
    defaultRepeatable = {
      entity_name: "Team Member",
      min_items: 1,
      max_items: 4,
      add_button_text: "+ Add Member",
      fields: [
        { id: `rep_sub_1_${Date.now()}`, field_key: "name", field_type: "text", label: "Full Name", required: true, display_order: 0, enabled: true },
        { id: `rep_sub_2_${Date.now()}`, field_key: "role", field_type: "text", label: "Role", required: true, display_order: 1, enabled: true },
      ],
    };
  }

  const isLayout = LAYOUT_TYPES.includes(type);
  const valCfg: NonNullable<EventFormField["validation_config"]> = {};
  let description = type === "description" ? "Please read all instructions carefully before submitting the form." : "";

  if (UPLOAD_TYPES.includes(type)) {
    valCfg.allowed_types =
      type === "pdf_upload"
        ? ["pdf"]
        : type.includes("image") || type === "gallery_upload"
          ? ["jpg", "jpeg", "png", "webp"]
          : ["pdf", "doc", "docx", "png", "jpg"];
    valCfg.max_size_mb = 10;
    valCfg.allow_multiple_files = type === "gallery_upload";
    valCfg.max_files = type === "gallery_upload" ? 5 : 1;
  } else if (type === "title_block" || type === "heading") {
    valCfg.block_style = { alignment: "left", font_size: "xl", font_weight: "bold", subtitle: "" };
  } else if (type === "description" || type === "rich_text_block") {
    valCfg.block_style = { alignment: "left", font_size: "md", variant: "instructions" };
    valCfg.rich_html = "<p>Please read all instructions carefully before submitting the form.</p>";
  } else if (type === "info_card") {
    valCfg.block_style = { alignment: "left", font_size: "md", variant: "announcement" };
    const lines = [
      eventInfoContext?.mode ? `<p><strong>Mode:</strong> ${eventInfoContext.mode}</p>` : "",
      eventInfoContext?.venue ? `<p><strong>Venue:</strong> ${eventInfoContext.venue}</p>` : "",
      eventInfoContext?.eventStartDate
        ? `<p><strong>Date:</strong> ${eventInfoContext.eventStartDate}${eventInfoContext.eventStartTime ? ` at ${eventInfoContext.eventStartTime}` : ""}</p>`
        : "",
      eventInfoContext?.instructions ? `<p>${eventInfoContext.instructions}</p>` : "<p>Key schedule, venue, and participant guidelines.</p>",
    ].filter(Boolean);
    valCfg.rich_html = lines.join("");
    description = [
      eventInfoContext?.mode ? `Mode: ${eventInfoContext.mode}` : "",
      eventInfoContext?.venue ? `Venue: ${eventInfoContext.venue}` : "",
      eventInfoContext?.eventStartDate ? `Date: ${eventInfoContext.eventStartDate}` : "",
    ]
      .filter(Boolean)
      .join(" • ") || "Key schedule, venue, and participant guidelines.";
  } else if (type === "image_block") {
    valCfg.media_config = { alignment: "center", width_percent: 85, caption: "" };
  } else if (type === "video_block") {
    valCfg.media_config = { video_url: "", video_description: "" };
  } else if (type === "number") {
    valCfg.number_mode = "decimal";
  }

  return {
    id: newId,
    field_key: newKey,
    field_type: type,
    label: labelMap[type] || "Untitled Block",
    description,
    placeholder: "",
    required: !isLayout,
    display_order: orderIndex,
    enabled: true,
    section_id: sectionId,
    options_config: defaultOptions,
    rating_config: defaultRatingConfig,
    repeatable_config: defaultRepeatable,
    validation_config: valCfg,
  };
}

function resolveAudienceIdFromEvent(evt?: EventItem | null): string {
  if (!evt) return "all";
  const audPayload = evt.audience_payload;
  if (
    (evt.audience_type === "custom" || evt.audience_type === "mentor_mentees") &&
    audPayload &&
    typeof audPayload === "object"
  ) {
    const mKey = String(audPayload.mentor_key || "").toLowerCase();
    if (mKey) return `mentor_${mKey}`;
    const hay = `${audPayload.mentor_name || ""} ${audPayload.mentor_email || ""}`.toLowerCase();
    if (hay.includes("lekha")) return "mentor_lekha";
    if (hay.includes("lurdhu") || hay.includes("lurdh")) return "mentor_lurdhmary";
    if (hay.includes("priya") || hay.includes("pachai") || hay.includes("pachhai")) {
      return "mentor_pachhaiammal_priya";
    }
  }
  return "all";
}

function buildInitialMetaState(evt?: EventItem | null): UnifiedEventMetaState {
  const defaults = getDefaultEventDates();
  const evStart = evt?.event_start_at
    ? utcIsoToLocalDateAndTime(evt.event_start_at, "09:00")
    : { date: defaults.eventStartDate, time: "09:00" };
  const evEnd = evt?.event_end_at
    ? utcIsoToLocalDateAndTime(evt.event_end_at, "17:00")
    : { date: defaults.eventEndDate, time: "17:00" };
  const regStart = evt?.registration_start_at
    ? utcIsoToLocalDateAndTime(evt.registration_start_at, "09:00")
    : { date: defaults.regStartDate, time: "09:00" };
  const regEnd = evt?.registration_deadline
    ? utcIsoToLocalDateAndTime(evt.registration_deadline, "23:59")
    : { date: defaults.regDeadlineDate, time: "23:59" };
  const schedNotif = evt?.notification_schedule
    ? utcIsoToLocalDateAndTime(evt.notification_schedule, "09:00")
    : { date: "", time: "09:00" };

  return {
    title: evt?.title || "",
    subtitle: evt?.subtitle || "",
    shortDescription: evt?.short_description || "",
    detailedDescription: evt?.detailed_description || "",
    category: evt?.category || "Workshop",
    customCategory: evt?.custom_category || "",
    venue: evt?.venue || "",
    mode: evt?.mode || "Offline",
    meetingUrl: evt?.online_meeting_url || evt?.meeting_url || "",
    eventStartDate: evStart.date,
    eventStartTime: evStart.time,
    eventEndDate: evEnd.date,
    eventEndTime: evEnd.time,
    regStartDate: regStart.date,
    regStartTime: regStart.time,
    regDeadlineDate: regEnd.date,
    regDeadlineTime: regEnd.time,
    academicYear: evt?.academic_year || "2024-2025",
    semesterId: evt?.semester_id || "",
    posterUrl: evt?.banner_image_url || evt?.poster_url || "",
    galleryImages: evt?.gallery_images || [],
    attachments: evt?.attachments || [],
    audienceType: evt?.audience_type || "all",
    selectedAudienceId: resolveAudienceIdFromEvent(evt),
    contactPerson: evt?.contact_person || "",
    contactEmail: evt?.contact_email || "",
    contactPhone: evt?.contact_phone || "",
    instructions: evt?.instructions || "",
    termsConditions: evt?.terms_conditions || "",
    registrationCapacity: evt?.registration_capacity != null ? String(evt.registration_capacity) : "",
    allowMultipleResponses: Boolean(evt?.allow_multiple_responses),
    allowEditSubmission: Boolean(evt?.allow_edit_submission),
    closeAfterDeadline: evt ? evt.close_after_deadline !== false : true,
    isRegistrationEnabled: evt ? evt.is_registration_enabled !== false : true,
    notifyStudents: Boolean(evt?.notify_students),
    notificationTitle: evt?.notification_title || evt?.title || "",
    notificationMessage: evt?.notification_message || evt?.short_description || "",
    notificationImageUrl: evt?.notification_image_url || evt?.poster_url || "",
    notificationPriority: (evt?.notification_priority as UnifiedEventMetaState["notificationPriority"]) || "normal",
    notificationDisplayMode:
      evt?.notification_display_mode === "both" ? "both" : "bell_only",
    notificationCtaLabel: evt?.notification_cta_label || "Register Now",
    notificationTiming: evt?.notification_schedule ? "scheduled" : "with_event",
    notificationScheduledDate: schedNotif.date,
    notificationScheduledTime: schedNotif.time,
    sendUpdateNotification: false,
    updateMessage: "",
  };
}

export const EventFormBuilder: React.FC<EventFormBuilderProps> = ({
  event: initialEvent = null,
  semesters: propSemesters = [],
  initialFields = [],
  initialSections = [],
  initialFormSettings = null,
  onSaved,
  onBack,
  onSwitchEvent,
}) => {
  const authToken = getStoredToken();
  const { theme: appTheme } = useTheme();
  const isDarkMode = appTheme === "dark";

  // Persistent event identity (null while creating a new event until first save/publish)
  const [currentEvent, setCurrentEvent] = useState<EventItem | null>(initialEvent || null);
  const [idempotencyKey] = useState<string>(() =>
    initialEvent ? "" : `evt_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`
  );
  const [meta, setMeta] = useState<UnifiedEventMetaState>(() => buildInitialMetaState(initialEvent));
  const [fetchedSemesters, setFetchedSemesters] = useState<SemesterResponse[]>([]);
  const semesters = propSemesters && propSemesters.length > 0 ? propSemesters : fetchedSemesters;

  // Audience state (All 61 students + Mentor cohorts)
  const [audienceOptions, setAudienceOptions] = useState<EventAudienceOption[]>([]);
  const [totalStudentCount, setTotalStudentCount] = useState<number>(61);
  const [loadingAudience, setLoadingAudience] = useState<boolean>(true);

  // Collapsible Stage 2 settings panels (Event Info/Schedule/Rules, Audience & Notifications open)
  const [openPanels, setOpenPanels] = useState<Record<MetadataPanelKey, boolean>>({
    details: true,
    media: false,
    audience: true,
    notifications: true,
  });

  const detailsPanelRef = useRef<HTMLDivElement | null>(null);
  const mediaPanelRef = useRef<HTMLDivElement | null>(null);
  const audiencePanelRef = useRef<HTMLDivElement | null>(null);
  const notificationsPanelRef = useRef<HTMLDivElement | null>(null);
  const titleInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (propSemesters && propSemesters.length > 0) return;
    let active = true;
    api
      .getSemesters()
      .then((res) => {
        if (active && res && Array.isArray(res)) setFetchedSemesters(res);
      })
      .catch(() => { });
    return () => {
      active = false;
    };
  }, [propSemesters]);

  useEffect(() => {
    let active = true;
    eventsApi
      .getAudienceOptions()
      .then((res) => {
        if (!active) return;
        if (res && Array.isArray(res.options) && res.options.length > 0) {
          setAudienceOptions(res.options);
          setTotalStudentCount(res.total_students ?? 61);
        }
      })
      .catch(() => { })
      .finally(() => {
        if (active) setLoadingAudience(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const effectiveAudienceOptions: EventAudienceOption[] = useMemo(() => {
    if (audienceOptions.length > 0) return audienceOptions;
    return [
      {
        id: "all",
        audience_type: "all",
        mentor_key: "all",
        title: `All ${totalStudentCount} Students`,
        subtitle: "Complete CCE Cohort",
        description: `Targets all ${totalStudentCount} enrolled CCE students across every mentor.`,
        student_count: totalStudentCount,
        audience_payload: null,
      },
      {
        id: "mentor_lekha",
        audience_type: "custom",
        mentor_key: "lekha",
        mentor_name: "P. LEKHA",
        title: "Lekha Mentees",
        subtitle: "Loading mentor allocation...",
        description: "Students allocated under mentor Lekha.",
        student_count: 0,
        audience_payload: { mode: "mentor_mentees", mentor_key: "lekha", mentor_name: "P. LEKHA" },
      },
      {
        id: "mentor_lurdhmary",
        audience_type: "custom",
        mentor_key: "lurdhmary",
        mentor_name: "LURDHUMARY J",
        title: "Lurdhmary Mentees",
        subtitle: "Loading mentor allocation...",
        description: "Students allocated under mentor Lurdhmary.",
        student_count: 0,
        audience_payload: { mode: "mentor_mentees", mentor_key: "lurdhmary", mentor_name: "LURDHUMARY J" },
      },
      {
        id: "mentor_pachhaiammal_priya",
        audience_type: "custom",
        mentor_key: "pachhaiammal_priya",
        mentor_name: "Dr. Pachaiammal Alias Priya",
        title: "Pachhaiammal Priya Mentees",
        subtitle: "Loading mentor allocation...",
        description: "Students allocated under mentor Pachhaiammal Priya.",
        student_count: 0,
        audience_payload: { mode: "mentor_mentees", mentor_key: "pachhaiammal_priya", mentor_name: "Dr. Pachaiammal Alias Priya" },
      },
    ];
  }, [audienceOptions, totalStudentCount]);

  const selectedAudienceOption = useMemo(() => {
    return effectiveAudienceOptions.find((o) => o.id === meta.selectedAudienceId) || effectiveAudienceOptions[0];
  }, [effectiveAudienceOptions, meta.selectedAudienceId]);

  const recipientCount =
    loadingAudience && audienceOptions.length === 0
      ? "..."
      : selectedAudienceOption?.student_count ?? totalStudentCount;

  // Sections state
  const [sections, setSections] = useState<FormSection[]>(() => {
    if (initialSections && initialSections.length > 0) {
      return [...initialSections].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
    }
    return [{ id: "sec_default", title: "General Details", description: "", order: 0 }];
  });

  // Fields / Content Blocks state
  const [fields, setFields] = useState<EventFormField[]>(() => {
    if (initialFields && initialFields.length > 0) {
      return initialFields.map((f, idx) => ({
        ...f,
        section_id: f.section_id || (initialSections[0]?.id || "sec_default"),
        display_order: f.display_order ?? idx,
      }));
    }
    return [
      {
        id: "field_name_default",
        field_key: "full_name",
        field_type: "text",
        label: "Student Name",
        description: "",
        placeholder: "Enter your full name",
        required: true,
        display_order: 0,
        enabled: true,
        section_id: "sec_default",
      },
      {
        id: "field_reg_default",
        field_key: "register_number",
        field_type: "text",
        label: "Register Number",
        placeholder: "e.g. 24CCE001",
        required: true,
        display_order: 1,
        enabled: true,
        section_id: "sec_default",
      },
    ];
  });

  // Form Settings + Theme state
  const [formSettings, setFormSettings] = useState<FormSettings>(() => ({
    form_title: initialFormSettings?.form_title ?? "",
    form_description: initialFormSettings?.form_description ?? "",
    custom_instructions: initialFormSettings?.custom_instructions ?? "",
    submit_button_label: initialFormSettings?.submit_button_label ?? "Submit Registration",
    success_message: initialFormSettings?.success_message ?? "",
    allow_multiple_responses: initialFormSettings?.allow_multiple_responses ?? Boolean(initialEvent?.allow_multiple_responses),
    allow_edit_submission: initialFormSettings?.allow_edit_submission ?? Boolean(initialEvent?.allow_edit_submission),
    allow_resubmission: initialFormSettings?.allow_resubmission ?? Boolean(initialEvent?.allow_edit_submission),
    registration_capacity: initialFormSettings?.registration_capacity ?? initialEvent?.registration_capacity ?? null,
    submission_deadline: initialFormSettings?.submission_deadline ?? "",
    show_progress_indicator: initialFormSettings?.show_progress_indicator !== false,
    show_section_navigation: initialFormSettings?.show_section_navigation !== false,
    theme: {
      ...DEFAULT_FORM_THEME,
      ...(initialFormSettings?.theme || {}),
    },
  }));

  const [activeSectionId, setActiveSectionId] = useState<string>(sections[0]?.id || "sec_default");
  const [selectedFieldId, setSelectedFieldId] = useState<string | null>(fields[0]?.id || null);
  const [layoutMode, setLayoutMode] = useState<FormLayoutMode>(initialEvent?.form_layout_mode || "single_page");
  const [eventStatus, setEventStatus] = useState<string>(initialEvent?.status || "draft");
  const [isDirty, setIsDirty] = useState<boolean>(!initialEvent);
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);

  // Overlays / Drawers / Modes / Two-Stage Flow
  const [editorStage, setEditorStage] = useState<"form" | "settings">("form");
  const [viewMode, setViewMode] = useState<"editor" | "preview">("editor");
  const [pendingLocalDraft, setPendingLocalDraft] = useState<{
    meta: UnifiedEventMetaState;
    fields: EventFormField[];
    sections: FormSection[];
    formSettings: FormSettings;
    layoutMode: FormLayoutMode;
    savedAt: string;
  } | null>(null);
  const [previewDevice, setPreviewDevice] = useState<"desktop" | "mobile">("desktop");
  const [showThemeDrawer, setShowThemeDrawer] = useState<boolean>(false);
  const [showImportModal, setShowImportModal] = useState<boolean>(false);
  const [showTemplatesModal, setShowTemplatesModal] = useState<boolean>(false);
  const [showSaveTemplateModal, setShowSaveTemplateModal] = useState<boolean>(false);
  const [pendingTemplate, setPendingTemplate] = useState<EventTemplate | null>(null);
  const [confirmScratch, setConfirmScratch] = useState<boolean>(false);
  const [editingSectionLogicId, setEditingSectionLogicId] = useState<string | null>(null);
  const [draggedFieldId, setDraggedFieldId] = useState<string | null>(null);

  // Template saving state
  const [tplName, setTplName] = useState<string>("");
  const [tplCategory, setTplCategory] = useState<string>(initialEvent?.category || "Workshop");
  const [tplPurpose, setTplPurpose] = useState<string>("");
  const [tplDescription, setTplDescription] = useState<string>("");
  const [savingTemplate, setSavingTemplate] = useState<boolean>(false);

  // Save / Publish / Duplicate status
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [isPublishing, setIsPublishing] = useState<boolean>(false);
  const [isDuplicating, setIsDuplicating] = useState<boolean>(false);
  const [saveSuccess, setSaveSuccess] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const theme = useMemo(() => getResolvedTheme(formSettings.theme), [formSettings.theme]);

  const updateMeta = (patch: Partial<UnifiedEventMetaState>) => {
    setMeta((prev) => ({ ...prev, ...patch }));
    setIsDirty(true);
  };

  const togglePanel = (panel: MetadataPanelKey) => {
    setOpenPanels((prev) => ({ ...prev, [panel]: !prev[panel] }));
  };

  const focusPanel = (panel: MetadataPanelKey) => {
    setViewMode("editor");
    setEditorStage("settings");
    setOpenPanels((prev) => ({ ...prev, [panel]: true }));
    const refMap: Record<MetadataPanelKey, React.RefObject<HTMLDivElement | null>> = {
      details: detailsPanelRef,
      media: mediaPanelRef,
      audience: audiencePanelRef,
      notifications: notificationsPanelRef,
    };
    setTimeout(() => {
      refMap[panel]?.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 80);
  };

  // Safe local draft autosave & restore for unsaved work
  const localDraftStorageKey = `cce_forms_draft_${initialEvent?.id || "new"}`;

  useEffect(() => {
    if (initialEvent) return;
    try {
      const raw = window.localStorage.getItem(localDraftStorageKey);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.fields) && (parsed.fields.length > 0 || parsed.meta?.title)) {
        queueMicrotask(() => setPendingLocalDraft(parsed));
      }
    } catch {
      // Ignore malformed local draft
    }
  }, [initialEvent, localDraftStorageKey]);

  useEffect(() => {
    if (!isDirty) return;
    const timer = window.setTimeout(() => {
      try {
        window.localStorage.setItem(
          localDraftStorageKey,
          JSON.stringify({
            meta,
            fields,
            sections,
            formSettings,
            layoutMode,
            savedAt: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
          })
        );
      } catch {
        // Ignore storage quota errors
      }
    }, 800);
    return () => window.clearTimeout(timer);
  }, [isDirty, meta, fields, sections, formSettings, layoutMode, localDraftStorageKey]);

  const handleRestoreLocalDraft = () => {
    if (!pendingLocalDraft) return;
    setMeta(pendingLocalDraft.meta);
    setFields(pendingLocalDraft.fields);
    if (Array.isArray(pendingLocalDraft.sections) && pendingLocalDraft.sections.length > 0) {
      setSections(pendingLocalDraft.sections);
      setActiveSectionId(pendingLocalDraft.sections[0].id);
    }
    if (pendingLocalDraft.formSettings) {
      setFormSettings(pendingLocalDraft.formSettings);
    }
    if (pendingLocalDraft.layoutMode) {
      setLayoutMode(pendingLocalDraft.layoutMode);
    }
    setPendingLocalDraft(null);
    setIsDirty(true);
    setSaveSuccess("Restored unsaved form draft.");
  };

  const handleDismissLocalDraft = () => {
    setPendingLocalDraft(null);
    try {
      window.localStorage.removeItem(localDraftStorageKey);
    } catch {
      // Ignore
    }
  };

  // Detect invalid destination IDs or circular loops before saving
  const navigationWarnings = useMemo(() => {
    const warnings: string[] = [];
    const validIds = new Set(sections.map((s) => s.id));
    const edges = new Map<string, Set<string>>();
    sections.forEach((s) => edges.set(s.id, new Set()));

    sections.forEach((sec, idx) => {
      const addEdge = (target: string | undefined, label: string) => {
        if (!target || target === "__submit__") return;
        if (target === "__next__") {
          if (idx + 1 < sections.length) edges.get(sec.id)?.add(sections[idx + 1].id);
          return;
        }
        if (!validIds.has(target)) {
          warnings.push(`"${sec.title}" (${label}) points to a deleted section.`);
          return;
        }
        if (target === sec.id) {
          warnings.push(`"${sec.title}" (${label}) loops back to itself.`);
          return;
        }
        edges.get(sec.id)?.add(target);
      };

      addEdge(sec.after_section_action, "After section");
      fields
        .filter((f) => (f.section_id || sections[0]?.id) === sec.id && f.validation_config?.go_to_section_on_answer)
        .forEach((f) => {
          const routes = f.validation_config?.option_routes || {};
          Object.entries(routes).forEach(([optVal, target]) => {
            addEdge(target, `"${f.label}" = ${optVal}`);
          });
        });
    });

    const state = new Map<string, number>();
    const hasCycle = (node: string): boolean => {
      state.set(node, 1);
      for (const nxt of edges.get(node) || []) {
        if (state.get(nxt) === 1) return true;
        if (!state.get(nxt) && hasCycle(nxt)) return true;
      }
      state.set(node, 2);
      return false;
    };
    for (const s of sections) {
      if (!state.get(s.id) && hasCycle(s.id)) {
        warnings.push("Circular navigation detected between sections. Branches must move forward or end with 'Submit form'.");
        break;
      }
    }
    return warnings;
  }, [sections, fields]);

  // Insert block right after selected field (or at end of active section)
  const insertBlockAtCursor = (type: FormFieldType) => {
    setSaveSuccess(null);
    setErrorMessage(null);
    setIsDirty(true);
    const selected = fields.find((f) => f.id === selectedFieldId);
    const targetSecId = selected?.section_id || activeSectionId || sections[0]?.id || "sec_default";
    const newBlock = buildDefaultBlock(type, targetSecId, fields.length, fields.length, {
      title: meta.title,
      venue: meta.venue,
      mode: meta.mode,
      eventStartDate: meta.eventStartDate,
      eventStartTime: meta.eventStartTime,
      instructions: meta.instructions,
    });

    setFields((prev) => {
      const next = [...prev];
      if (selectedFieldId) {
        const idx = next.findIndex((f) => f.id === selectedFieldId);
        if (idx !== -1) {
          next.splice(idx + 1, 0, newBlock);
          return next.map((f, i) => ({ ...f, display_order: i }));
        }
      }
      let lastIdx = -1;
      for (let i = next.length - 1; i >= 0; i--) {
        if ((next[i].section_id || sections[0]?.id) === targetSecId) {
          lastIdx = i;
          break;
        }
      }
      if (lastIdx !== -1) next.splice(lastIdx + 1, 0, newBlock);
      else next.push(newBlock);
      return next.map((f, i) => ({ ...f, display_order: i }));
    });
    setActiveSectionId(targetSecId);
    setSelectedFieldId(newBlock.id);
  };

  // Import selected blocks right at the cursor position
  const handleImportBlocks = (imported: EventFormField[]) => {
    setIsDirty(true);
    const selected = fields.find((f) => f.id === selectedFieldId);
    const targetSecId = selected?.section_id || activeSectionId || sections[0]?.id || "sec_default";
    const cloned = imported.map((f, i) => ({
      ...JSON.parse(JSON.stringify(f)),
      id: `imp_${Date.now()}_${i}_${Math.random().toString(36).slice(2, 5)}`,
      field_key: `${f.field_key}_imp_${Math.floor(Math.random() * 900 + 100)}`,
      section_id: targetSecId,
    }));

    setFields((prev) => {
      const next = [...prev];
      const idx = selectedFieldId ? next.findIndex((f) => f.id === selectedFieldId) : -1;
      if (idx !== -1) next.splice(idx + 1, 0, ...cloned);
      else next.push(...cloned);
      return next.map((f, i) => ({ ...f, display_order: i }));
    });
    if (cloned[0]) setSelectedFieldId(cloned[0].id);
    setSaveSuccess(`Imported ${cloned.length} block(s) into "${sections.find((s) => s.id === targetSecId)?.title || "Section"}".`);
  };

  const handleUpdateField = (id: string, patch: Partial<EventFormField>) => {
    setIsDirty(true);
    setFields((prev) => prev.map((f) => (f.id === id ? { ...f, ...patch } : f)));
  };

  const handleChangeFieldType = (id: string, nextType: FormFieldType) => {
    const target = fields.find((f) => f.id === id);
    if (!target) return;
    const blueprint = buildDefaultBlock(nextType, target.section_id || activeSectionId, target.display_order, fields.length);
    const patch: Partial<EventFormField> = { field_type: nextType };
    if (CHOICE_TYPES.includes(nextType) && (!target.options_config || target.options_config.length === 0)) {
      patch.options_config = blueprint.options_config;
    }
    if (RATING_TYPES.includes(nextType)) {
      patch.rating_config = blueprint.rating_config;
    }
    if (nextType === "repeatable_group" && !target.repeatable_config) {
      patch.repeatable_config = blueprint.repeatable_config;
    }
    if (UPLOAD_TYPES.includes(nextType)) {
      patch.validation_config = { ...(target.validation_config || {}), ...(blueprint.validation_config || {}) };
    }
    if (LAYOUT_TYPES.includes(nextType)) {
      patch.required = false;
    }
    handleUpdateField(id, patch);
  };

  const handleDuplicateField = (field: EventFormField) => {
    setIsDirty(true);
    const newId = generateUniqueId("field");
    const dup: EventFormField = {
      ...JSON.parse(JSON.stringify(field)),
      id: newId,
      field_key: generateUniqueId(`${field.field_key}_copy`),
      label: `${field.label} (Copy)`,
    };
    setFields((prev) => {
      const next = [...prev];
      const idx = next.findIndex((f) => f.id === field.id);
      if (idx !== -1) next.splice(idx + 1, 0, dup);
      else next.push(dup);
      return next.map((f, i) => ({ ...f, display_order: i }));
    });
    setSelectedFieldId(newId);
  };

  const handleDeleteField = (id: string) => {
    setIsDirty(true);
    setFields((prev) => {
      const next = prev.filter((f) => f.id !== id).map((f, i) => ({ ...f, display_order: i }));
      if (selectedFieldId === id) setSelectedFieldId(next[0]?.id || null);
      return next;
    });
  };

  const handleMoveField = (id: string, direction: "up" | "down") => {
    setIsDirty(true);
    setFields((prev) => {
      const idx = prev.findIndex((f) => f.id === id);
      if (idx === -1) return prev;
      const targetIdx = direction === "up" ? idx - 1 : idx + 1;
      if (targetIdx < 0 || targetIdx >= prev.length) return prev;
      const copy = [...prev];
      [copy[idx], copy[targetIdx]] = [copy[targetIdx], copy[idx]];
      copy[targetIdx] = { ...copy[targetIdx], section_id: prev[targetIdx].section_id };
      return copy.map((f, i) => ({ ...f, display_order: i }));
    });
  };

  // Sections
  const handleAddSection = () => {
    setIsDirty(true);
    const selected = fields.find((f) => f.id === selectedFieldId);
    const curSecId = selected?.section_id || activeSectionId;
    const curIdx = sections.findIndex((s) => s.id === curSecId);
    const insertAt = curIdx !== -1 ? curIdx + 1 : sections.length;
    const newSecId = generateUniqueId("sec");
    const newSec: FormSection = {
      id: newSecId,
      title: `Section ${sections.length + 1}`,
      description: "",
      order: insertAt,
      after_section_action: "__next__",
    };
    setSections((prev) => {
      const next = [...prev];
      next.splice(insertAt, 0, newSec);
      return next.map((s, idx) => ({ ...s, order: idx }));
    });
    setActiveSectionId(newSecId);
    if (sections.length >= 1) {
      setLayoutMode("multi_step");
    }
    setSaveSuccess(`Added "${newSec.title}".`);
  };

  const handleUpdateSection = (secId: string, patch: Partial<FormSection>) => {
    setIsDirty(true);
    setSections((prev) => prev.map((s) => (s.id === secId ? { ...s, ...patch } : s)));
  };

  const handleMoveSection = (secId: string, direction: "up" | "down") => {
    setIsDirty(true);
    setSections((prev) => {
      const idx = prev.findIndex((s) => s.id === secId);
      if (idx === -1) return prev;
      const target = direction === "up" ? idx - 1 : idx + 1;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      [copy[idx], copy[target]] = [copy[target], copy[idx]];
      return copy.map((s, i) => ({ ...s, order: i }));
    });
  };

  const handleDuplicateSection = (secId: string) => {
    setIsDirty(true);
    const src = sections.find((s) => s.id === secId);
    if (!src) return;
    const newSecId = `sec_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
    const newSec: FormSection = {
      ...JSON.parse(JSON.stringify(src)),
      id: newSecId,
      title: `${src.title} (Copy)`,
      order: sections.length,
    };
    const secFields = fields.filter((f) => (f.section_id || sections[0]?.id) === secId);
    const clonedFields = secFields.map((f, i) => ({
      ...JSON.parse(JSON.stringify(f)),
      id: `field_${Date.now()}_${i}_${Math.random().toString(36).slice(2, 5)}`,
      field_key: `${f.field_key}_copy_${Math.floor(Math.random() * 900 + 100)}`,
      section_id: newSecId,
    }));
    setSections((prev) => [...prev, newSec].map((s, idx) => ({ ...s, order: idx })));
    setFields((prev) => [...prev, ...clonedFields].map((f, idx) => ({ ...f, display_order: idx })));
    setActiveSectionId(newSecId);
  };

  const handleRemoveSection = (secId: string) => {
    if (sections.length <= 1) {
      setErrorMessage("A form must have at least one section.");
      return;
    }
    setIsDirty(true);
    const remaining = sections.filter((s) => s.id !== secId).map((s, i) => ({ ...s, order: i }));
    const fallbackId = remaining[0].id;
    setSections(remaining);
    setFields((prev) => prev.map((f) => (f.section_id === secId ? { ...f, section_id: fallbackId } : f)));
    if (activeSectionId === secId) setActiveSectionId(fallbackId);
  };

  // Drag and Drop
  const handleDropOnField = (targetFieldId: string, targetSectionId: string) => {
    if (!draggedFieldId || draggedFieldId === targetFieldId) return;
    setIsDirty(true);
    setFields((prev) => {
      const copy = [...prev];
      const fromIdx = copy.findIndex((f) => f.id === draggedFieldId);
      const toIdx = copy.findIndex((f) => f.id === targetFieldId);
      if (fromIdx === -1 || toIdx === -1) return prev;
      const [moved] = copy.splice(fromIdx, 1);
      moved.section_id = targetSectionId;
      copy.splice(toIdx, 0, moved);
      return copy.map((f, idx) => ({ ...f, display_order: idx }));
    });
    setDraggedFieldId(null);
  };

  const handleDropToSectionEnd = (targetSectionId: string) => {
    if (!draggedFieldId) return;
    setIsDirty(true);
    setFields((prev) => {
      const copy = [...prev];
      const fromIdx = copy.findIndex((f) => f.id === draggedFieldId);
      if (fromIdx === -1) return prev;
      const [moved] = copy.splice(fromIdx, 1);
      moved.section_id = targetSectionId;
      copy.push(moved);
      return copy.map((f, idx) => ({ ...f, display_order: idx }));
    });
    setActiveSectionId(targetSectionId);
    setDraggedFieldId(null);
  };

  // Template / Scratch Handlers
  const applyTemplateNow = (tpl: EventTemplate) => {
    setIsDirty(true);
    const nextSections =
      tpl.sections_config && tpl.sections_config.length > 0
        ? tpl.sections_config
        : [{ id: "sec_default", title: "General Information", order: 0 }];
    const fallbackSecId = nextSections[0].id;
    const nextFields = (tpl.fields_config || []).map((f, idx) => ({
      ...f,
      id: f.id || `tpl_f_${Date.now()}_${idx}`,
      section_id: f.section_id || fallbackSecId,
      display_order: f.display_order ?? idx,
      enabled: f.enabled !== false,
    }));
    setSections(nextSections);
    setFields(nextFields);
    setLayoutMode(tpl.form_layout_mode || "multi_step");
    if (!currentEvent && !meta.title.trim()) {
      updateMeta({
        title: tpl.default_title || tpl.name,
        subtitle: tpl.default_subtitle || tpl.description || "",
        shortDescription: tpl.description || "",
        detailedDescription: tpl.purpose || "",
        category: tpl.category || "Workshop",
        mode: tpl.default_mode || meta.mode,
      });
    }
    setActiveSectionId(fallbackSecId);
    setSelectedFieldId(nextFields[0]?.id || null);
    setPendingTemplate(null);
    setShowTemplatesModal(false);
    setSaveSuccess(`Loaded "${tpl.name}" template. Review and click Save Draft or Publish Event.`);
  };

  const handleLoadTemplate = (tpl: EventTemplate) => {
    if (fields.length > 0) {
      setShowTemplatesModal(false);
      setPendingTemplate(tpl);
      return;
    }
    applyTemplateNow(tpl);
  };

  const handleResetScratch = () => {
    setIsDirty(true);
    const blankSecId = `sec_${Date.now()}`;
    const firstQ = buildDefaultBlock("text", blankSecId, 0, 0);
    setSections([{ id: blankSecId, title: "Section 1", description: "", order: 0 }]);
    setFields([firstQ]);
    setActiveSectionId(blankSecId);
    setSelectedFieldId(firstQ.id);
    setConfirmScratch(false);
    setSaveSuccess("Started a fresh blank form canvas.");
  };

  const handleSaveAsCustomTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tplName.trim()) return;
    setSavingTemplate(true);
    setErrorMessage(null);
    try {
      await eventsApi.saveCustomTemplate({
        name: tplName.trim(),
        category: tplCategory || "Workshop",
        purpose: tplPurpose.trim() || `Template from ${meta.title || "CCE Event"}`,
        description: tplDescription.trim() || `${sections.length} sections, ${fields.length} blocks`,
        form_layout_mode: layoutMode,
        sections_config: sections,
        fields_config: fields,
      });
      setShowSaveTemplateModal(false);
      setTplName("");
      setTplPurpose("");
      setTplDescription("");
      setSaveSuccess(`Saved custom CCE Forms template "${tplName.trim()}"!`);
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : "Failed to save template.");
    } finally {
      setSavingTemplate(false);
    }
  };

  // Unified Save: Validates Event Metadata + Form Blocks + Theme + Audience + Notifications
  const validateAndSaveAll = async (): Promise<EventItem | null> => {
    if (!meta.title.trim()) {
      setErrorMessage("Please enter an Event Title in the header card.");
      setTimeout(() => titleInputRef.current?.focus(), 50);
      return null;
    }
    if (!meta.eventStartDate || !meta.eventEndDate || !meta.regStartDate || !meta.regDeadlineDate) {
      setErrorMessage("Please complete Event Schedule and Registration dates.");
      focusPanel("details");
      return null;
    }

    const eventStartAt = localDateTimeToUtcIso(meta.eventStartDate, meta.eventStartTime);
    const eventEndAt = localDateTimeToUtcIso(meta.eventEndDate, meta.eventEndTime);
    const regStartAt = localDateTimeToUtcIso(meta.regStartDate, meta.regStartTime);
    const regDeadlineAt = localDateTimeToUtcIso(meta.regDeadlineDate, meta.regDeadlineTime);

    if (Date.parse(eventEndAt) < Date.parse(eventStartAt)) {
      setErrorMessage("Event end date/time cannot be earlier than event start date/time.");
      focusPanel("details");
      return null;
    }
    if (Date.parse(regDeadlineAt) < Date.parse(regStartAt)) {
      setErrorMessage("Registration deadline cannot be earlier than registration start date/time.");
      focusPanel("details");
      return null;
    }
    if (meta.mode !== "Offline" && meta.meetingUrl.trim() && !/^https?:\/\//i.test(meta.meetingUrl.trim())) {
      setErrorMessage("Online meeting link must start with http:// or https://.");
      focusPanel("details");
      return null;
    }
    if (meta.notifyStudents && meta.notificationTiming === "scheduled" && !meta.notificationScheduledDate) {
      setErrorMessage("Please choose a scheduled date for the student notification.");
      focusPanel("notifications");
      return null;
    }

    if (fields.length === 0) {
      setErrorMessage("Add at least one block or question before saving.");
      return null;
    }
    if (navigationWarnings.length > 0) {
      setErrorMessage(navigationWarnings[0]);
      return null;
    }

    // Prepare and validate form blocks
    const preparedFields: EventFormField[] = [];
    for (let i = 0; i < fields.length; i++) {
      const f = { ...fields[i], display_order: i };
      const vCfg = { ...(f.validation_config || {}) };

      if (f.field_type === "video_block") {
        const vidUrl = String(vCfg.media_config?.video_url || f.default_value || "").trim();
        if (!vidUrl) {
          setErrorMessage(`Video block "${f.label}" requires a valid YouTube, Vimeo, or Google Drive URL.`);
          setSelectedFieldId(f.id);
          return null;
        }
        const parsed = parseVideoEmbedUrl(vidUrl);
        if (!parsed.valid) {
          setErrorMessage(`Video block "${f.label}": ${parsed.error}`);
          setSelectedFieldId(f.id);
          return null;
        }
        vCfg.media_config = { ...(vCfg.media_config || {}), video_url: vidUrl, embed_url: parsed.embedUrl };
        f.default_value = parsed.embedUrl;
      }

      if (["description", "rich_text_block", "info_card"].includes(f.field_type) && vCfg.rich_html) {
        vCfg.rich_html = sanitizeRichHtml(vCfg.rich_html);
      }
      if (f.help_text !== undefined) {
        vCfg.help_text = f.help_text;
      }
      f.validation_config = vCfg;
      preparedFields.push(f);
    }

    const hasBranching =
      sections.some((s) => Boolean(s.after_section_action && s.after_section_action !== "__next__") || Boolean(s.navigation_rules?.length)) ||
      preparedFields.some((f) => Boolean(f.validation_config?.go_to_section_on_answer));
    const effectiveLayout: FormLayoutMode =
      sections.length > 1 && (hasBranching || layoutMode === "multi_step") ? "multi_step" : layoutMode;

    const chosenAudienceType: "all" | "custom" = selectedAudienceOption?.id === "all" ? "all" : "custom";
    const audiencePayload =
      chosenAudienceType === "all"
        ? null
        : selectedAudienceOption?.audience_payload || {
          mode: "mentor_mentees",
          mentor_key: selectedAudienceOption?.mentor_key,
          mentor_name: selectedAudienceOption?.mentor_name,
        };

    const capNum = meta.registrationCapacity.trim() ? parseInt(meta.registrationCapacity.trim(), 10) : null;

    const eventPayload: EventCreateRequest = {
      title: meta.title.trim(),
      subtitle: meta.subtitle.trim() || undefined,
      category: meta.category === "Other" && meta.customCategory.trim() ? meta.customCategory.trim() : meta.category,
      custom_category: meta.customCategory.trim() || undefined,
      short_description: meta.shortDescription.trim() || undefined,
      detailed_description: meta.detailedDescription.trim() || undefined,
      venue: meta.venue.trim() || undefined,
      mode: meta.mode,
      meeting_url: meta.mode !== "Offline" ? meta.meetingUrl.trim() || undefined : undefined,
      online_meeting_url: meta.mode !== "Offline" ? meta.meetingUrl.trim() || undefined : undefined,
      event_start_at: eventStartAt,
      event_end_at: eventEndAt,
      registration_start_at: regStartAt,
      registration_deadline: regDeadlineAt,
      academic_year: meta.academicYear,
      semester_id: meta.semesterId || undefined,
      poster_url: meta.posterUrl || undefined,
      banner_image_url: meta.posterUrl || undefined,
      gallery_images: meta.galleryImages.length > 0 ? meta.galleryImages : undefined,
      attachments: meta.attachments.length > 0 ? meta.attachments : undefined,
      audience_type: chosenAudienceType,
      audience_payload: audiencePayload,
      contact_person: meta.contactPerson.trim() || undefined,
      contact_email: meta.contactEmail.trim() || undefined,
      contact_phone: meta.contactPhone.trim() || undefined,
      instructions: meta.instructions.trim() || undefined,
      terms_conditions: meta.termsConditions.trim() || undefined,
      form_layout_mode: effectiveLayout,
      registration_capacity: capNum,
      allow_multiple_responses: meta.allowMultipleResponses,
      allow_edit_submission: meta.allowEditSubmission,
      close_after_deadline: meta.closeAfterDeadline,
      is_registration_enabled: meta.isRegistrationEnabled,
      notify_students: meta.notifyStudents,
      notification_title: meta.notificationTitle.trim() || meta.title.trim(),
      notification_message:
        meta.notificationMessage.trim() ||
        meta.shortDescription.trim() ||
        `Registration is now open for ${meta.title.trim()}.`,
      notification_image_url: meta.notificationImageUrl.trim() || meta.posterUrl || undefined,
      notification_priority: meta.notificationPriority,
      notification_display_mode: meta.notificationDisplayMode,
      notification_cta_label: meta.notificationCtaLabel.trim() || "Register Now",
      notification_schedule:
        meta.notificationTiming === "scheduled" && meta.notificationScheduledDate
          ? localDateTimeToUtcIso(meta.notificationScheduledDate, meta.notificationScheduledTime)
          : undefined,
      send_update_notification: Boolean(currentEvent && meta.sendUpdateNotification),
      update_message: currentEvent && meta.sendUpdateNotification ? meta.updateMessage.trim() : undefined,
      idempotency_key: !currentEvent && idempotencyKey ? idempotencyKey : undefined,
    };

    let savedEvt: EventItem;
    if (currentEvent) {
      savedEvt = await eventsApi.updateEvent(currentEvent.id, eventPayload);
    } else {
      savedEvt = await eventsApi.createEvent(eventPayload);
    }

    await eventsApi.saveEventForm(savedEvt.id, preparedFields, sections, {
      ...formSettings,
      allow_multiple_responses: meta.allowMultipleResponses,
      allow_edit_submission: meta.allowEditSubmission,
      registration_capacity: capNum,
    });

    const refreshed = await eventsApi.getEvent(savedEvt.id).catch(() => savedEvt);
    setCurrentEvent(refreshed);
    setLayoutMode(effectiveLayout);
    setEventStatus(refreshed.status);
    setIsDirty(false);
    setLastSavedAt(new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }));
    try {
      window.localStorage.removeItem(localDraftStorageKey);
    } catch {
      // Ignore
    }
    setPendingLocalDraft(null);
    if (meta.sendUpdateNotification) {
      setMeta((m) => ({ ...m, sendUpdateNotification: false, updateMessage: "" }));
    }
    return refreshed;
  };

  const handleSaveDraft = async () => {
    setIsSaving(true);
    setErrorMessage(null);
    setSaveSuccess(null);
    try {
      const saved = await validateAndSaveAll();
      if (saved) {
        setSaveSuccess("Event details, CCE Forms blocks, theme & settings saved!");
        onSaved?.(saved);
      }
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : "Failed to save event draft.");
    } finally {
      setIsSaving(false);
    }
  };

  const handlePublishForm = async () => {
    setIsPublishing(true);
    setErrorMessage(null);
    setSaveSuccess(null);
    try {
      const saved = await validateAndSaveAll();
      if (!saved) return;
      const pubRes = await eventsApi.publishEvent(saved.id);
      const publishedEvt = pubRes?.event || saved;
      setCurrentEvent(publishedEvt);
      setEventStatus(publishedEvt.status || "published");
      setIsDirty(false);
      setLastSavedAt(new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }));
      setSaveSuccess(
        meta.notifyStudents
          ? "Event & CCE Forms published live! Student in-app notifications dispatched."
          : "Event & CCE Forms published live to target students!"
      );
      onSaved?.(publishedEvt);
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : "Failed to publish event.");
    } finally {
      setIsPublishing(false);
    }
  };

  const handleDuplicateEvent = async () => {
    setIsDuplicating(true);
    setErrorMessage(null);
    try {
      const saved = await validateAndSaveAll();
      if (!saved) return;
      const res = await eventsApi.duplicateEvent(saved.id);
      setSaveSuccess(res?.message || "Event & form duplicated as a new draft!");
      onSaved?.(saved);
      if (res?.event && onSwitchEvent) {
        onSwitchEvent(res.event);
      }
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : "Failed to duplicate event.");
    } finally {
      setIsDuplicating(false);
    }
  };

  const radiusCls = getRadiusClass(theme.corner_radius);

  // Build live preview EventItem snapshot from unified state
  const previewEventSnapshot: EventItem = useMemo(
    () => ({
      ...(currentEvent || {
        id: "preview_new_event",
        status: "draft",
        created_by: "",
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      }),
      title: meta.title || "Untitled CCE Event",
      subtitle: meta.subtitle,
      category: meta.category === "Other" && meta.customCategory ? meta.customCategory : meta.category,
      custom_category: meta.customCategory,
      short_description: meta.shortDescription,
      detailed_description: meta.detailedDescription,
      venue: meta.venue,
      mode: meta.mode,
      meeting_url: meta.meetingUrl,
      online_meeting_url: meta.meetingUrl,
      poster_url: meta.posterUrl,
      banner_image_url: meta.posterUrl,
      attachments: meta.attachments,
      gallery_images: meta.galleryImages,
      contact_person: meta.contactPerson,
      contact_email: meta.contactEmail,
      contact_phone: meta.contactPhone,
      instructions: meta.instructions,
      terms_conditions: meta.termsConditions,
      event_start_at: meta.eventStartDate
        ? localDateTimeToUtcIso(meta.eventStartDate, meta.eventStartTime)
        : new Date().toISOString(),
      event_end_at: meta.eventEndDate
        ? localDateTimeToUtcIso(meta.eventEndDate, meta.eventEndTime)
        : new Date().toISOString(),
      registration_start_at: meta.regStartDate
        ? localDateTimeToUtcIso(meta.regStartDate, meta.regStartTime)
        : new Date().toISOString(),
      registration_deadline: meta.regDeadlineDate
        ? localDateTimeToUtcIso(meta.regDeadlineDate, meta.regDeadlineTime)
        : new Date().toISOString(),
      allow_multiple_responses: meta.allowMultipleResponses,
      allow_edit_submission: meta.allowEditSubmission,
      close_after_deadline: meta.closeAfterDeadline,
      is_registration_enabled: meta.isRegistrationEnabled,
      form_layout_mode: layoutMode,
      registration_capacity: meta.registrationCapacity ? Number(meta.registrationCapacity) : null,
    }),
    [currentEvent, meta, layoutMode]
  );

  // Floating 7-icon CCE Forms insert toolbar
  const floatingTools: Array<{ icon: React.ReactNode; shortLabel: string; label: string; action: () => void }> = [
    { icon: <PlusCircle className="w-[18px] h-[18px]" />, shortLabel: "Question", label: "Add Question", action: () => insertBlockAtCursor("radio") },
    { icon: <FileDown className="w-[18px] h-[18px]" />, shortLabel: "Import", label: "Import Questions", action: () => setShowImportModal(true) },
    { icon: <Type className="w-[18px] h-[18px]" />, shortLabel: "Title", label: "Add Title", action: () => insertBlockAtCursor("title_block") },
    { icon: <AlignLeft className="w-[18px] h-[18px]" />, shortLabel: "Text", label: "Add Description / Text", action: () => insertBlockAtCursor("description") },
    { icon: <ImageIcon className="w-[18px] h-[18px]" />, shortLabel: "Image", label: "Add Image", action: () => insertBlockAtCursor("image_block") },
    { icon: <Video className="w-[18px] h-[18px]" />, shortLabel: "Video", label: "Add Video", action: () => insertBlockAtCursor("video_block") },
    { icon: <Rows3 className="w-[18px] h-[18px]" />, shortLabel: "Section", label: "Add Section", action: handleAddSection },
  ];

  const resolvedHeroBanner = theme.banner_image_url || meta.posterUrl;
  const questionCount = fields.filter((f) => !LAYOUT_TYPES.includes(f.field_type)).length;

  return (
    <div className="space-y-4">
      {/* ===================================================================== */}
      {/* CCE FORMS UNIFIED TOP STICKY HEADER BAR                               */}
      {/* ===================================================================== */}
      <div className="sticky top-2 z-30 rounded-2xl border border-slate-200 dark:border-[#2a2a2a] bg-white/95 dark:bg-[#181818]/95 backdrop-blur-md px-3.5 sm:px-4 py-2.5 shadow-sm flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg hover:bg-slate-100 dark:hover:bg-[#242424] text-slate-600 dark:text-slate-300 text-xs font-semibold cursor-pointer shrink-0 border border-slate-200 dark:border-[#2e2e2e] transition-colors"
              title="Close & Return to Events"
              aria-label="Return to Events"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Exit</span>
            </button>
          )}
          <div
            className="w-8 h-8 rounded-lg flex items-center justify-center text-white shrink-0 shadow-2xs"
            style={{ backgroundColor: theme.theme_color }}
            aria-hidden="true"
          >
            <LayoutTemplate className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-slate-100 dark:bg-[#242424] text-slate-700 dark:text-[#D4D4D4] border border-slate-200/80 dark:border-[#303030]">
                CCE Forms
              </span>
              <h2
                onClick={() => {
                  setEditorStage("form");
                  setViewMode("editor");
                  setTimeout(() => titleInputRef.current?.focus(), 40);
                }}
                className="text-sm font-semibold text-slate-900 dark:text-[#F8F8F8] truncate cursor-pointer max-w-[200px] sm:max-w-[280px]"
                title={meta.title || "Untitled Form"}
              >
                {meta.title.trim() || "Untitled Form"}
              </h2>
              <span
                className={`px-2 py-0.5 rounded-full text-[11px] font-medium shrink-0 border ${
                  eventStatus === "published"
                    ? "bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/60"
                    : "bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800/60"
                }`}
              >
                {currentEvent ? eventStatus : "Draft"}
              </span>
              <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-emerald-50/70 dark:bg-[#5DD62C]/15 text-[#2a6113] dark:text-[#5DD62C] border border-emerald-200/70 dark:border-[#5DD62C]/30">
                {editorStage === "form" ? "Stage 1: Form Editor" : "Stage 2: Event Settings"}
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-[#A3A3A3] flex items-center gap-2 mt-0.5">
              <span>
                {sections.length} Section{sections.length > 1 ? "s" : ""} &bull; {questionCount} Question{questionCount !== 1 ? "s" : ""}
              </span>
              <span>&bull;</span>
              <span
                className={`inline-flex items-center gap-1 ${
                  isSaving || isPublishing
                    ? "text-[#337418] dark:text-[#5DD62C] font-medium"
                    : isDirty
                      ? "text-amber-600 dark:text-amber-400 font-medium"
                      : "text-emerald-600 dark:text-[#5DD62C] font-medium"
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    isSaving || isPublishing
                      ? "bg-[#337418] dark:bg-[#5DD62C] animate-pulse"
                      : isDirty
                      ? "bg-amber-500"
                      : "bg-emerald-500 dark:bg-[#5DD62C]"
                  }`}
                />
                {isSaving
                  ? "Saving draft..."
                  : isPublishing
                    ? "Publishing..."
                    : isDirty
                      ? "Unsaved changes"
                      : lastSavedAt
                        ? `Saved at ${lastSavedAt}`
                        : "All changes synced"}
              </span>
            </p>
          </div>
        </div>

        {/* Grouped Action Controls */}
        <div className="flex flex-wrap items-center gap-1.5">
          {editorStage === "form" ? (
            <>
              <button
                type="button"
                onClick={() => setShowThemeDrawer(true)}
                className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-slate-200 dark:border-[#2e2e2e] bg-slate-50 dark:bg-[#222222] hover:bg-slate-100 dark:hover:bg-[#2a2a2a] text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
                title="Customize form theme, colors, fonts & header image"
              >
                <Palette className="w-3.5 h-3.5" />
                <span>Theme</span>
              </button>

              <button
                type="button"
                onClick={() => setViewMode(viewMode === "editor" ? "preview" : "editor")}
                className={`inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                  viewMode === "preview"
                    ? "border-[#337418] dark:border-[#5DD62C] bg-emerald-50 dark:bg-[#5DD62C]/15 text-[#2a6113] dark:text-[#5DD62C]"
                    : "border-slate-200 dark:border-[#2e2e2e] bg-slate-50 dark:bg-[#222222] hover:bg-slate-100 dark:hover:bg-[#2a2a2a] text-slate-700 dark:text-slate-200"
                }`}
                title={viewMode === "preview" ? "Return to Editor Canvas" : "Preview Form (Desktop & Mobile)"}
              >
                {viewMode === "preview" ? <PenLine className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                <span>{viewMode === "preview" ? "Back to Editor" : "Preview"}</span>
              </button>

              <span className="hidden sm:block h-5 w-px bg-slate-200 dark:bg-[#2e2e2e] mx-0.5" />

              <button
                type="button"
                onClick={() => setShowTemplatesModal(true)}
                className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-slate-200 dark:border-[#2e2e2e] bg-slate-50 dark:bg-[#222222] hover:bg-slate-100 dark:hover:bg-[#2a2a2a] text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
                title="Choose from CCE Forms Templates"
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Templates</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setTplName(`${meta.title || "Event"} Template`);
                  setTplCategory(meta.category || "Workshop");
                  setShowSaveTemplateModal(true);
                }}
                disabled={fields.length === 0}
                className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-slate-200 dark:border-[#2e2e2e] bg-slate-50 dark:bg-[#222222] hover:bg-slate-100 dark:hover:bg-[#2a2a2a] text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors cursor-pointer disabled:opacity-40"
                title="Save Current Form as Reusable Template"
              >
                <BookmarkPlus className="w-3.5 h-3.5" />
                <span className="hidden md:inline">Save Tpl</span>
              </button>

              <button
                type="button"
                onClick={handleDuplicateEvent}
                disabled={isDuplicating}
                className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-slate-200 dark:border-[#2e2e2e] bg-slate-50 dark:bg-[#222222] hover:bg-slate-100 dark:hover:bg-[#2a2a2a] text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors cursor-pointer disabled:opacity-50"
                title="Duplicate Form & Event as New Draft"
              >
                <Copy className="w-3.5 h-3.5" />
                <span className="hidden md:inline">{isDuplicating ? "Cloning..." : "Duplicate"}</span>
              </button>

              <button
                type="button"
                onClick={() => setConfirmScratch(true)}
                className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-slate-200 dark:border-[#2e2e2e] bg-slate-50 dark:bg-[#222222] hover:bg-rose-50 dark:hover:bg-rose-950/30 hover:text-rose-600 dark:hover:text-rose-400 hover:border-rose-200 dark:hover:border-rose-900/60 text-xs font-medium text-slate-600 dark:text-slate-300 transition-colors cursor-pointer"
                title="Reset Form Blocks"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span className="hidden md:inline">Clear</span>
              </button>

              <span className="hidden sm:block h-5 w-px bg-slate-200 dark:bg-[#2e2e2e] mx-0.5" />

              <button
                type="button"
                onClick={handleSaveDraft}
                disabled={isSaving || isPublishing}
                className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-slate-300 dark:border-[#3a3a3a] bg-white dark:bg-[#222222] hover:bg-slate-50 dark:hover:bg-[#2c2c2c] text-xs font-semibold text-slate-800 dark:text-[#F5F5F5] transition-colors cursor-pointer disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{isSaving ? "Saving..." : "Save Draft"}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setViewMode("editor");
                  setEditorStage("settings");
                }}
                className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-lg bg-[#337418] hover:bg-[#295f13] dark:bg-[#5DD62C] dark:hover:bg-[#4ec224] text-white dark:text-[#0F0F0F] text-xs font-semibold shadow-2xs active:scale-[0.98] transition-all cursor-pointer"
              >
                <span>Continue to Event Settings</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => {
                  setViewMode("editor");
                  setEditorStage("form");
                }}
                className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-slate-200 dark:border-[#2e2e2e] bg-slate-50 dark:bg-[#222222] hover:bg-slate-100 dark:hover:bg-[#2a2a2a] text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back to Form Editor</span>
              </button>

              <button
                type="button"
                onClick={() => setViewMode(viewMode === "editor" ? "preview" : "editor")}
                className={`inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                  viewMode === "preview"
                    ? "border-[#337418] dark:border-[#5DD62C] bg-emerald-50 dark:bg-[#5DD62C]/15 text-[#2a6113] dark:text-[#5DD62C]"
                    : "border-slate-200 dark:border-[#2e2e2e] bg-slate-50 dark:bg-[#222222] hover:bg-slate-100 dark:hover:bg-[#2a2a2a] text-slate-700 dark:text-slate-200"
                }`}
              >
                {viewMode === "preview" ? <PenLine className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                <span>{viewMode === "preview" ? "Back to Settings" : "Preview"}</span>
              </button>

              <button
                type="button"
                onClick={handleSaveDraft}
                disabled={isSaving || isPublishing}
                className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-slate-300 dark:border-[#3a3a3a] bg-white dark:bg-[#222222] hover:bg-slate-50 dark:hover:bg-[#2c2c2c] text-xs font-semibold text-slate-800 dark:text-[#F5F5F5] transition-colors cursor-pointer disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{isSaving ? "Saving..." : "Save Draft"}</span>
              </button>

              <button
                type="button"
                onClick={handlePublishForm}
                disabled={isSaving || isPublishing}
                className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-lg bg-[#337418] hover:bg-[#295f13] dark:bg-[#5DD62C] dark:hover:bg-[#4ec224] text-white dark:text-[#0F0F0F] text-xs font-semibold shadow-2xs active:scale-[0.98] transition-all cursor-pointer disabled:opacity-50"
              >
                {eventStatus === "published" && currentEvent ? (
                  <Check className="w-3.5 h-3.5" />
                ) : (
                  <Rocket className="w-3.5 h-3.5" />
                )}
                <span>
                  {isPublishing
                    ? "Publishing..."
                    : eventStatus === "published" && currentEvent
                    ? "Update Published"
                    : "Publish Event"}
                </span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Unsaved Local Draft Restore Banner */}
      {pendingLocalDraft && (
        <div className="p-3.5 rounded-xl bg-emerald-50/70 dark:bg-[#5DD62C]/10 border border-emerald-200 dark:border-[#5DD62C]/30 text-xs sm:text-[13px] text-slate-800 dark:text-[#E5E5E5] flex flex-wrap items-center justify-between gap-2">
          <span>
            Unsaved CCE Forms draft found from <strong>{pendingLocalDraft.savedAt}</strong>. Restore your previous work?
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={handleDismissLocalDraft}
              className="px-3 h-8 rounded-lg border border-slate-300 dark:border-[#333] bg-white dark:bg-[#222222] text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              Dismiss
            </button>
            <button
              type="button"
              onClick={handleRestoreLocalDraft}
              className="px-3 h-8 rounded-lg bg-[#337418] dark:bg-[#5DD62C] text-white dark:text-[#0F0F0F] text-xs font-semibold cursor-pointer"
            >
              Restore Draft
            </button>
          </div>
        </div>
      )}

      {/* Inline Warnings & Feedback Banners */}
      {navigationWarnings.length > 0 && (
        <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200 space-y-1">
          <p className="font-bold inline-flex items-center gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
            <span>Branching Navigation Warning</span>
          </p>
          {navigationWarnings.map((w, i) => (
            <p key={i} className="pl-5">• {w}</p>
          ))}
        </div>
      )}

      {pendingTemplate && (
        <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200 flex flex-wrap items-center justify-between gap-2">
          <span>
            Replace canvas blocks with <strong>&ldquo;{pendingTemplate.name}&rdquo;</strong> CCE Forms template?
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setPendingTemplate(null)}
              className="px-3 py-1.5 rounded-lg border border-amber-300 dark:border-amber-800 bg-white dark:bg-[#222222] text-slate-800 dark:text-slate-200 text-xs font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => applyTemplateNow(pendingTemplate)}
              className="px-3 py-1.5 rounded-lg bg-amber-600 text-white text-xs font-semibold cursor-pointer"
            >
              Confirm Load
            </button>
          </div>
        </div>
      )}

      {confirmScratch && (
        <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-900 dark:text-rose-200 flex flex-wrap items-center justify-between gap-2">
          <span>Clear current form blocks and start fresh? (Event metadata stays intact)</span>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setConfirmScratch(false)}
              className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-[#333] bg-white dark:bg-[#222222] text-slate-700 dark:text-slate-200 text-xs font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleResetScratch}
              className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer"
            >
              Reset Blocks
            </button>
          </div>
        </div>
      )}

      {saveSuccess && (
        <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-800 dark:text-emerald-300 font-semibold flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{saveSuccess}</span>
          </span>
          <button type="button" onClick={() => setSaveSuccess(null)} className="cursor-pointer p-1 hover:opacity-75" aria-label="Dismiss message">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {errorMessage && (
        <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-800 dark:text-rose-300 font-semibold flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{errorMessage}</span>
          </span>
          <button type="button" onClick={() => setErrorMessage(null)} className="cursor-pointer p-1 hover:opacity-75" aria-label="Dismiss error">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Drawers & Helper Modals */}
      <FormThemeCustomizer
        isOpen={showThemeDrawer}
        onClose={() => setShowThemeDrawer(false)}
        formSettings={formSettings}
        onChangeSettings={(next) => {
          setIsDirty(true);
          setFormSettings(next);
        }}
        eventTitle={meta.title || "Untitled Event"}
      />

      <FormImportQuestionsModal
        isOpen={showImportModal}
        onClose={() => setShowImportModal(false)}
        currentEventId={currentEvent?.id || ""}
        onImport={handleImportBlocks}
      />

      <EventTemplatesLibraryModal
        isOpen={showTemplatesModal}
        onClose={() => setShowTemplatesModal(false)}
        onSelectTemplate={handleLoadTemplate}
      />

      {showSaveTemplateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <form
            onSubmit={handleSaveAsCustomTemplate}
            className="w-full max-w-md bg-white dark:bg-[#1a1a1a] rounded-2xl border border-slate-200 dark:border-[#2d2d2d] shadow-2xl p-5 space-y-4"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-[#292929]">
              <h3 className="text-sm font-bold text-slate-900 dark:text-[#F5F5F5]">Save as Reusable CCE Forms Template</h3>
              <button
                type="button"
                onClick={() => setShowSaveTemplateModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-[#252525] cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold mb-1">Template Name *</label>
                <input
                  type="text"
                  required
                  value={tplName}
                  onChange={(e) => setTplName(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-[#2d2d2d] bg-slate-50 dark:bg-[#121212]"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Category</label>
                <select
                  value={tplCategory}
                  onChange={(e) => setTplCategory(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-[#2d2d2d] bg-slate-50 dark:bg-[#121212]"
                >
                  <option value="Workshop">Workshop</option>
                  <option value="Hackathon">Hackathon</option>
                  <option value="Internship">Internship</option>
                  <option value="Examination">Examination</option>
                  <option value="Feedback">Feedback</option>
                  <option value="Custom">Custom</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Description</label>
                <textarea
                  rows={2}
                  value={tplDescription}
                  onChange={(e) => setTplDescription(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-[#2d2d2d] bg-slate-50 dark:bg-[#121212]"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowSaveTemplateModal(false)}
                className="px-4 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-[#333] bg-white dark:bg-[#222222] text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingTemplate}
                className="px-4 py-2 text-xs font-semibold rounded-xl bg-blue-600 dark:bg-[#5DD62C] text-white dark:text-black cursor-pointer disabled:opacity-50"
              >
                {savingTemplate ? "Saving..." : "Save Template"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ===================================================================== */}
      {/* VIEW 1: CCE FORMS PREVIEW (DESKTOP / MOBILE)                          */}
      {/* ===================================================================== */}
      {viewMode === "preview" ? (
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200 dark:border-[#292929] bg-white dark:bg-[#181818] p-3 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-blue-600 dark:text-[#5DD62C]">
              CCE Forms Preview — Event info, poster, conditional branching, content blocks &amp; theme active
            </span>
            <div className="inline-flex rounded-lg bg-slate-100 dark:bg-[#202020] p-1 border border-slate-200 dark:border-[#2d2d2d]">
              <button
                type="button"
                onClick={() => setPreviewDevice("desktop")}
                className={`inline-flex items-center gap-1.5 px-3 py-1 text-xs font-semibold rounded cursor-pointer transition-colors ${previewDevice === "desktop" ? "bg-blue-600 dark:bg-[#5DD62C] text-white dark:text-black" : "text-slate-600 dark:text-[#A3A3A3]"
                  }`}
              >
                <Monitor className="w-3.5 h-3.5" />
                <span>Desktop</span>
              </button>
              <button
                type="button"
                onClick={() => setPreviewDevice("mobile")}
                className={`inline-flex items-center gap-1.5 px-3 py-1 text-xs font-semibold rounded cursor-pointer transition-colors ${previewDevice === "mobile" ? "bg-blue-600 dark:bg-[#5DD62C] text-white dark:text-black" : "text-slate-600 dark:text-[#A3A3A3]"
                  }`}
              >
                <Smartphone className="w-3.5 h-3.5" />
                <span>Mobile</span>
              </button>
            </div>
          </div>

          <div
            className={`mx-auto transition-all ${previewDevice === "mobile"
              ? "max-w-sm border-4 border-slate-800 rounded-3xl p-2 shadow-2xl"
              : "max-w-3xl"
              }`}
          >
            <DynamicStudentFormRenderer
              event={previewEventSnapshot}
              form={{
                id: "preview_version",
                event_id: previewEventSnapshot.id,
                version_number: 1,
                status: "draft",
                sections_config: sections,
                form_settings: formSettings,
                fields,
                created_by: previewEventSnapshot.created_by,
                created_at: previewEventSnapshot.created_at,
              }}
              isPreviewMode={true}
            />
          </div>
        </div>
      ) : editorStage === "settings" ? (
        /* =================================================================== */
        /* STAGE 2: FINAL EVENT CONFIGURATION & PUBLISHING                     */
        /* =================================================================== */
        <div className="rounded-3xl border border-slate-200 dark:border-[#292929] bg-[#F2F5F7] dark:bg-[#121212] p-4 sm:p-8 min-h-[78vh] transition-colors">
          <div className="max-w-3xl mx-auto space-y-5">
            {/* Stage 2 Review Summary Bar */}
            <div className="rounded-2xl border border-slate-200 dark:border-[#2d2d2d] bg-white dark:bg-[#181818] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <SlidersHorizontal className="w-4 h-4 text-[#337418] dark:text-[#5DD62C] shrink-0" />
                  <h3 className="pgpa-h2 text-slate-900 dark:text-[#F8F8F8] truncate">
                    Final Event Configuration
                  </h3>
                </div>
                <p className="text-xs sm:text-[13px] text-slate-500 dark:text-[#A3A3A3] mt-1 truncate">
                  Form: <strong className="font-medium text-slate-800 dark:text-[#E5E5E5]">{meta.title || "Untitled Form"}</strong> &bull;{" "}
                  {sections.length} Section{sections.length > 1 ? "s" : ""} &bull; {questionCount} Question{questionCount !== 1 ? "s" : ""}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setViewMode("preview")}
                  className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl border border-slate-200 dark:border-[#2e2e2e] bg-slate-50 dark:bg-[#222222] hover:bg-slate-100 dark:hover:bg-[#2a2a2a] text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>Review Form</span>
                </button>
                <button
                  type="button"
                  onClick={() => setEditorStage("form")}
                  className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl border border-slate-200 dark:border-[#2e2e2e] bg-white dark:bg-[#202020] hover:bg-slate-50 dark:hover:bg-[#282828] text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Edit Form</span>
                </button>
              </div>
            </div>

            <EventMetadataCanvasCards
              eventId={currentEvent?.id}
              isEdit={Boolean(currentEvent)}
              meta={meta}
              onChange={updateMeta}
              layoutMode={layoutMode}
              onChangeLayoutMode={(m) => {
                setIsDirty(true);
                setLayoutMode(m);
              }}
              semesters={semesters}
              audienceOptions={effectiveAudienceOptions}
              selectedAudienceOption={selectedAudienceOption}
              recipientCount={recipientCount}
              loadingAudience={loadingAudience}
              openPanels={openPanels}
              onTogglePanel={togglePanel}
              themeColor={theme.theme_color}
              radiusClass={radiusCls}
              onError={(msg) => setErrorMessage(msg)}
              panelRefs={{
                details: detailsPanelRef,
                media: mediaPanelRef,
                audience: audiencePanelRef,
                notifications: notificationsPanelRef,
              }}
            />

            {/* Stage 2 Final Action Bar */}
            <div className="rounded-2xl border border-slate-200 dark:border-[#2d2d2d] bg-white dark:bg-[#181818] p-4 flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
              <button
                type="button"
                onClick={() => setEditorStage("form")}
                className="inline-flex items-center justify-center gap-1.5 h-10 px-4 rounded-xl border border-slate-300 dark:border-[#2e2e2e] text-sm font-medium text-slate-700 dark:text-[#E5E5E5] hover:bg-slate-50 dark:hover:bg-[#222222] transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Back to Form Editor</span>
              </button>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                <button
                  type="button"
                  onClick={handleSaveDraft}
                  disabled={isSaving || isPublishing}
                  className="inline-flex items-center justify-center gap-1.5 h-10 px-4 rounded-xl border border-slate-300 dark:border-[#2e2e2e] bg-transparent hover:bg-slate-50 dark:hover:bg-[#222222] text-sm font-medium text-slate-700 dark:text-[#E5E5E5] transition-colors cursor-pointer disabled:opacity-50"
                >
                  <Save className="w-4 h-4" />
                  <span>{isSaving ? "Saving..." : "Save Draft"}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setViewMode("preview")}
                  className="inline-flex items-center justify-center gap-1.5 h-10 px-4 rounded-xl border border-slate-300 dark:border-[#2e2e2e] bg-transparent hover:bg-slate-50 dark:hover:bg-[#222222] text-sm font-medium text-slate-700 dark:text-[#E5E5E5] transition-colors cursor-pointer"
                >
                  <Eye className="w-4 h-4" />
                  <span>Preview</span>
                </button>

                <button
                  type="button"
                  onClick={handlePublishForm}
                  disabled={isSaving || isPublishing}
                  className="inline-flex items-center justify-center gap-1.5 h-10 px-5 rounded-xl bg-[#337418] hover:bg-[#295f13] dark:bg-[#5DD62C] dark:hover:bg-[#4ec224] text-white dark:text-[#0F0F0F] text-sm font-semibold shadow-2xs transition-all cursor-pointer disabled:opacity-50"
                >
                  {eventStatus === "published" && currentEvent ? (
                    <Check className="w-4 h-4" />
                  ) : (
                    <Rocket className="w-4 h-4" />
                  )}
                  <span>
                    {isPublishing
                      ? "Publishing..."
                      : eventStatus === "published" && currentEvent
                      ? "Update Published"
                      : "Publish Event"}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* =================================================================== */
        /* STAGE 1: DEDICATED CCE FORMS BUILDER CANVAS + FLOATING TOOLBAR      */
        /* =================================================================== */
        <div
          className="rounded-3xl border border-slate-200 dark:border-[#292929] bg-[#F2F5F7] dark:bg-[#121212] p-4 sm:p-8 min-h-[78vh] transition-colors"
          style={{
            backgroundColor: !isDarkMode ? theme.background_color : undefined,
            fontFamily: getFontFamilyCss(theme.font_family),
          }}
        >
          <div className="max-w-4xl mx-auto flex items-start justify-center gap-4">
            {/* MAIN CCE FORMS EDITING COLUMN */}
            <div className="flex-1 max-w-3xl space-y-4">
              {/* Optional Header / Banner Image */}
              {resolvedHeroBanner ? (
                <div className={`relative group overflow-hidden border border-slate-200 dark:border-[#2d2d2d] shadow-xs bg-white dark:bg-[#181818] ${radiusCls}`}>
                  <img
                    src={resolveEventAssetUrl(resolvedHeroBanner, authToken)}
                    alt="Form Header Banner"
                    className="w-full h-36 sm:h-44 object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => setShowThemeDrawer(true)}
                    className="absolute top-3 right-3 inline-flex items-center gap-1.5 px-3 h-8 rounded-lg bg-slate-900/75 hover:bg-slate-900 text-white text-xs font-medium backdrop-blur-xs cursor-pointer transition-opacity"
                  >
                    <ImageIcon className="w-3.5 h-3.5" />
                    <span>Change Header Image</span>
                  </button>
                </div>
              ) : (
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => setShowThemeDrawer(true)}
                    className="inline-flex items-center gap-1.5 px-3 h-8 rounded-lg border border-slate-200 dark:border-[#2d2d2d] bg-white dark:bg-[#181818] hover:bg-slate-50 dark:hover:bg-[#222222] text-xs font-medium text-slate-600 dark:text-[#B0B0B0] cursor-pointer transition-colors"
                  >
                    <ImageIcon className="w-3.5 h-3.5" />
                    <span>Add Header Image</span>
                  </button>
                </div>
              )}

              {/* CLEAN CCE FORMS HEADER CARD */}
              <div
                className={`bg-white dark:bg-[#181818] border border-slate-200 dark:border-[#2d2d2d] p-5 sm:p-6 shadow-sm space-y-3 border-t-[10px] ${radiusCls} ${theme.content_alignment === "center" ? "text-center" : "text-left"
                  }`}
                style={{ borderTopColor: theme.theme_color }}
              >
                <div className="space-y-1.5">
                  <input
                    ref={titleInputRef}
                    type="text"
                    value={meta.title}
                    placeholder="Untitled Form (e.g. AI & Cloud Architecture Registration)"
                    onChange={(e) => {
                      const val = e.target.value;
                      updateMeta({ title: val });
                      setFormSettings((s) => ({ ...s, form_title: val }));
                    }}
                    className={`w-full font-bold text-slate-900 dark:text-[#F8F8F8] bg-transparent border-b border-slate-200/70 dark:border-[#2a2a2a] hover:border-slate-300 focus:border-[#337418] dark:focus:border-[#5DD62C] focus:outline-hidden pb-1.5 ${theme.content_alignment === "center" ? "text-center" : ""
                      } ${theme.heading_font_size === "xl"
                        ? "text-2xl sm:text-3xl"
                        : theme.heading_font_size === "sm"
                          ? "text-lg"
                          : theme.heading_font_size === "md"
                            ? "text-xl"
                            : "text-xl sm:text-2xl"
                      }`}
                  />
                  <input
                    type="text"
                    value={meta.subtitle}
                    placeholder="Optional form subtitle..."
                    onChange={(e) => updateMeta({ subtitle: e.target.value })}
                    className={`w-full text-sm font-medium text-[#337418] dark:text-[#5DD62C] bg-transparent border-b border-transparent hover:border-slate-200 focus:border-[#337418] dark:focus:border-[#5DD62C] focus:outline-hidden pb-0.5 ${theme.content_alignment === "center" ? "text-center" : ""
                      }`}
                  />
                </div>

                <textarea
                  rows={2}
                  value={meta.shortDescription}
                  placeholder="Form description shown to students at the top of the form..."
                  onChange={(e) => updateMeta({ shortDescription: e.target.value })}
                  maxLength={220}
                  className={`w-full text-sm text-slate-600 dark:text-[#A3A3A3] bg-transparent border-b border-transparent hover:border-slate-200 focus:border-[#337418] dark:focus:border-[#5DD62C] focus:outline-hidden resize-none ${theme.content_alignment === "center" ? "text-center" : ""
                    }`}
                />
              </div>

              {/* SECTIONS & ORDERED BLOCKS */}
              {sections.map((sec, secIdx) => {
                const secFields = fields.filter((f) => (f.section_id || sections[0]?.id) === sec.id);
                const isSecActive = activeSectionId === sec.id;
                const secRules: ConditionalRule[] = Array.isArray(sec.conditions)
                  ? sec.conditions
                  : sec.conditions?.rules || [];

                return (
                  <div key={sec.id} className="space-y-3 pt-2">
                    {/* CCE Forms Section Banner Card */}
                    <div
                      onClick={() => setActiveSectionId(sec.id)}
                      className={`bg-white dark:bg-[#181818] border transition-all p-4 sm:p-5 shadow-xs space-y-2.5 cursor-pointer ${radiusCls} ${isSecActive
                        ? "border-slate-300 dark:border-[#3d3d3d] ring-1 ring-black/5"
                        : "border-slate-200 dark:border-[#2d2d2d]"
                        }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span
                          className="text-[11px] font-bold text-white px-2.5 py-0.5 rounded-full"
                          style={{ backgroundColor: theme.theme_color }}
                        >
                          Section {secIdx + 1} of {sections.length}
                        </span>
                        <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            disabled={secIdx === 0}
                            onClick={() => handleMoveSection(sec.id, "up")}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#252525] disabled:opacity-25 cursor-pointer"
                            title="Move Section Up"
                            aria-label="Move Section Up"
                          >
                            <ChevronUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={secIdx === sections.length - 1}
                            onClick={() => handleMoveSection(sec.id, "down")}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#252525] disabled:opacity-25 cursor-pointer"
                            title="Move Section Down"
                            aria-label="Move Section Down"
                          >
                            <ChevronDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingSectionLogicId(editingSectionLogicId === sec.id ? null : sec.id)}
                            className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold cursor-pointer transition-colors ${secRules.length > 0
                              ? "bg-purple-100 text-purple-700 dark:bg-purple-950/50 dark:text-purple-300"
                              : "text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-[#252525]"
                              }`}
                            title="Section Conditional Skip / Visibility"
                          >
                            <GitBranch className="w-3 h-3" />
                            <span>{secRules.length > 0 ? `${secRules.length} Rule(s)` : "Visibility"}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDuplicateSection(sec.id)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-blue-600 dark:hover:text-[#5DD62C] hover:bg-slate-100 dark:hover:bg-[#252525] cursor-pointer"
                            title="Duplicate Section"
                            aria-label="Duplicate Section"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                          {sections.length > 1 && (
                            <button
                              type="button"
                              onClick={() => handleRemoveSection(sec.id)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                              title="Delete Section"
                              aria-label="Delete Section"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      <input
                        type="text"
                        value={sec.title}
                        onChange={(e) => handleUpdateSection(sec.id, { title: e.target.value })}
                        placeholder="Section title..."
                        className="w-full text-base font-bold text-slate-900 dark:text-[#F5F5F5] bg-transparent border-b border-transparent hover:border-slate-200 focus:border-blue-500 focus:outline-hidden pb-0.5"
                      />
                      <input
                        type="text"
                        value={sec.description || ""}
                        onChange={(e) => handleUpdateSection(sec.id, { description: e.target.value })}
                        placeholder="Section description (optional)..."
                        className="w-full text-xs text-slate-500 dark:text-[#A3A3A3] bg-transparent border-b border-transparent hover:border-slate-200 focus:border-blue-500 focus:outline-hidden"
                      />

                      {/* Section Visibility Editor */}
                      {editingSectionLogicId === sec.id && (
                        <div
                          className="p-3 rounded-xl border border-purple-200 dark:border-purple-900 bg-purple-50/40 dark:bg-purple-950/20 space-y-2 text-xs"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-purple-900 dark:text-purple-200">
                              Section Conditional Visibility Rules
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                const src = fields.find((f) => (f.section_id || sections[0]?.id) !== sec.id) || fields[0];
                                if (!src) return;
                                handleUpdateSection(sec.id, {
                                  conditions: {
                                    logic: "and",
                                    rules: [...secRules, { field: src.field_key, operator: "equals", value: "yes", action: "show" }],
                                  },
                                });
                              }}
                              className="text-[11px] font-semibold text-purple-700 dark:text-purple-300 cursor-pointer"
                            >
                              + Add Rule
                            </button>
                          </div>
                          {secRules.length === 0 ? (
                            <p className="text-[11px] text-slate-500 italic">
                              No rules — section visibility controlled by flow / answer branches.
                            </p>
                          ) : (
                            secRules.map((r, rIdx) => (
                              <div
                                key={rIdx}
                                className="grid grid-cols-1 sm:grid-cols-12 gap-1.5 items-center bg-white dark:bg-[#141414] p-1.5 rounded-lg border border-purple-200/70 dark:border-[#2d2d2d]"
                              >
                                <select
                                  value={r.action || "show"}
                                  onChange={(e) => {
                                    const updated = [...secRules];
                                    updated[rIdx] = { ...updated[rIdx], action: e.target.value as ConditionalRule["action"] };
                                    handleUpdateSection(sec.id, { conditions: { logic: "and", rules: updated } });
                                  }}
                                  className="sm:col-span-3 text-[11px] px-1.5 py-1 rounded border border-slate-200 dark:border-[#333]"
                                >
                                  <option value="show">Show If</option>
                                  <option value="skip">Skip If</option>
                                </select>
                                <select
                                  value={r.field}
                                  onChange={(e) => {
                                    const updated = [...secRules];
                                    updated[rIdx] = { ...updated[rIdx], field: e.target.value };
                                    handleUpdateSection(sec.id, { conditions: { logic: "and", rules: updated } });
                                  }}
                                  className="sm:col-span-4 text-[11px] px-1.5 py-1 rounded border border-slate-200 dark:border-[#333]"
                                >
                                  {fields.map((f) => (
                                    <option key={f.field_key} value={f.field_key}>
                                      {f.label}
                                    </option>
                                  ))}
                                </select>
                                <select
                                  value={r.operator}
                                  onChange={(e) => {
                                    const updated = [...secRules];
                                    updated[rIdx] = { ...updated[rIdx], operator: e.target.value as ConditionalRule["operator"] };
                                    handleUpdateSection(sec.id, { conditions: { logic: "and", rules: updated } });
                                  }}
                                  className="sm:col-span-2 text-[11px] px-1.5 py-1 rounded border border-slate-200 dark:border-[#333]"
                                >
                                  <option value="equals">=</option>
                                  <option value="not_equals">≠</option>
                                  <option value="contains">contains</option>
                                </select>
                                <div className="sm:col-span-3 flex items-center gap-1">
                                  <input
                                    type="text"
                                    value={r.value || ""}
                                    onChange={(e) => {
                                      const updated = [...secRules];
                                      updated[rIdx] = { ...updated[rIdx], value: e.target.value };
                                      handleUpdateSection(sec.id, { conditions: { logic: "and", rules: updated } });
                                    }}
                                    className="flex-1 min-w-0 text-[11px] px-2 py-1 rounded border border-slate-200 dark:border-[#333]"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const updated = secRules.filter((_, i) => i !== rIdx);
                                      handleUpdateSection(sec.id, {
                                        conditions: updated.length ? { logic: "and", rules: updated } : undefined,
                                      });
                                    }}
                                    className="text-slate-400 hover:text-rose-500 p-1 cursor-pointer"
                                    aria-label="Remove section rule"
                                  >
                                    <X className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>
                            ))
                          )}
                        </div>
                      )}
                    </div>

                    {/* Section Dropzone & Cards */}
                    <div
                      className="space-y-3"
                      onDragOver={(e) => {
                        if (draggedFieldId) e.preventDefault();
                      }}
                      onDrop={(e) => {
                        if (draggedFieldId) {
                          e.preventDefault();
                          handleDropToSectionEnd(sec.id);
                        }
                      }}
                    >
                      {secFields.length === 0 ? (
                        <div
                          onClick={() => setActiveSectionId(sec.id)}
                          className={`p-6 border-2 border-dashed border-slate-300 dark:border-[#333] bg-white/70 dark:bg-[#181818]/70 text-center space-y-2 ${radiusCls}`}
                        >
                          <p className="text-xs text-slate-500">This section has no blocks yet.</p>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setActiveSectionId(sec.id);
                              setSelectedFieldId(null);
                              const b = buildDefaultBlock("text", sec.id, fields.length, fields.length);
                              setFields((prev) => [...prev, b].map((x, i) => ({ ...x, display_order: i })));
                              setSelectedFieldId(b.id);
                              setIsDirty(true);
                            }}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold text-white cursor-pointer shadow-xs"
                            style={{ backgroundColor: theme.theme_color }}
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Add First Question Here</span>
                          </button>
                        </div>
                      ) : (
                        secFields.map((f) => {
                          const globalIdx = fields.findIndex((item) => item.id === f.id);
                          return (
                            <GoogleFormsFieldCard
                              key={f.id}
                              field={f}
                              allFields={fields}
                              sections={sections}
                              theme={theme}
                              isSelected={selectedFieldId === f.id}
                              isDragging={draggedFieldId === f.id}
                              canMoveUp={globalIdx > 0}
                              canMoveDown={globalIdx < fields.length - 1}
                              onSelect={() => {
                                setSelectedFieldId(f.id);
                                setActiveSectionId(sec.id);
                              }}
                              onUpdate={(patch) => handleUpdateField(f.id, patch)}
                              onChangeType={(nextType) => handleChangeFieldType(f.id, nextType)}
                              onDuplicate={() => handleDuplicateField(f)}
                              onDelete={() => handleDeleteField(f.id)}
                              onMoveUp={() => handleMoveField(f.id, "up")}
                              onMoveDown={() => handleMoveField(f.id, "down")}
                              onDragStart={(e) => {
                                setDraggedFieldId(f.id);
                                e.dataTransfer.effectAllowed = "move";
                              }}
                              onDragEnd={() => setDraggedFieldId(null)}
                              onDragOver={(e) => {
                                if (draggedFieldId && draggedFieldId !== f.id) e.preventDefault();
                              }}
                              onDrop={(e) => {
                                if (draggedFieldId && draggedFieldId !== f.id) {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  handleDropOnField(f.id, sec.id);
                                }
                              }}
                            />
                          );
                        })
                      )}
                    </div>

                    {/* Section Footer Navigation Rule */}
                    {sections.length > 1 && (
                      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 rounded-xl bg-white/80 dark:bg-[#181818]/90 border border-slate-200 dark:border-[#2d2d2d] text-xs">
                        <span className="font-semibold text-slate-600 dark:text-slate-300">
                          After section {secIdx + 1}:
                        </span>
                        <select
                          value={sec.after_section_action || "__next__"}
                          onChange={(e) => handleUpdateSection(sec.id, { after_section_action: e.target.value })}
                          className="text-xs font-semibold px-3 py-1 rounded-lg border border-slate-200 dark:border-[#333] bg-white dark:bg-[#141414]"
                        >
                          <option value="__next__">Continue to next section</option>
                          {sections.map((targetSec, tIdx) => (
                            <option key={targetSec.id} value={targetSec.id} disabled={targetSec.id === sec.id}>
                              Go to Section {tIdx + 1}: {targetSec.title}
                            </option>
                          ))}
                          <option value="__submit__">Submit form</option>
                        </select>
                      </div>
                    )}
                  </div>
                );
              })}

              {/* Stage 1 Bottom Continue Bar */}
              <div className="pt-4">
                <div className="rounded-2xl border border-slate-200 dark:border-[#2d2d2d] bg-white dark:bg-[#181818] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
                  <span className="text-xs sm:text-[13px] text-slate-500 dark:text-[#A3A3A3]">
                    Finished designing your form? Configure schedule, audience &amp; notifications next.
                  </span>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={handleSaveDraft}
                      disabled={isSaving || isPublishing}
                      className="inline-flex items-center justify-center gap-1.5 h-10 px-4 rounded-xl border border-slate-300 dark:border-[#2e2e2e] bg-transparent hover:bg-slate-50 dark:hover:bg-[#222222] text-sm font-medium text-slate-700 dark:text-[#E5E5E5] transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <Save className="w-4 h-4" />
                      <span>{isSaving ? "Saving..." : "Save Draft"}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditorStage("settings")}
                      className="inline-flex items-center justify-center gap-1.5 h-10 px-5 rounded-xl bg-[#337418] hover:bg-[#295f13] dark:bg-[#5DD62C] dark:hover:bg-[#4ec224] text-white dark:text-[#0F0F0F] text-sm font-semibold shadow-2xs transition-all cursor-pointer"
                    >
                      <span>Continue to Event Settings</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* FLOATING RIGHT-SIDE CCE FORMS INSERT TOOLBAR (Desktop Sticky Column) */}
            <div className="hidden md:flex flex-col gap-1 sticky top-24 p-1.5 rounded-2xl bg-white dark:bg-[#181818] border border-slate-200 dark:border-[#2d2d2d] shadow-md shrink-0">
              {floatingTools.map((tool) => (
                <button
                  key={tool.label}
                  type="button"
                  onClick={tool.action}
                  title={tool.label}
                  aria-label={tool.label}
                  className="group/tb relative w-9 h-9 rounded-xl hover:bg-slate-100 dark:hover:bg-[#262626] flex items-center justify-center text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-[#5DD62C] transition-colors cursor-pointer"
                >
                  {tool.icon}
                  <span className="pointer-events-none opacity-0 group-hover/tb:opacity-100 transition-opacity absolute right-11 whitespace-nowrap px-2.5 py-1 rounded-lg bg-slate-900 dark:bg-[#2a2a2a] border border-slate-700/50 text-white text-[11px] font-semibold shadow-lg">
                    {tool.label}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Mobile Sticky Floating Insert Toolbar */}
          <div className="md:hidden sticky bottom-3 z-20 mt-6 mx-auto max-w-md flex items-center justify-around gap-1 p-1.5 rounded-2xl bg-white/95 dark:bg-[#181818]/95 backdrop-blur-md border border-slate-200 dark:border-[#2d2d2d] shadow-xl overflow-x-auto">
            {floatingTools.map((tool) => (
              <button
                key={tool.label}
                type="button"
                onClick={tool.action}
                title={tool.label}
                aria-label={tool.label}
                className="flex flex-col items-center justify-center gap-0.5 px-2 py-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-[#252525] text-slate-700 dark:text-slate-200 cursor-pointer shrink-0"
              >
                {tool.icon}
                <span className="text-[9px] font-semibold truncate max-w-[46px]">
                  {tool.shortLabel}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
