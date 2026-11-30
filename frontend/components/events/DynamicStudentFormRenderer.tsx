"use client";

import React, { useState, useMemo } from "react";
import {
  EventItem,
  EventFormVersion,
  EventSubmissionItem,
  EventSubmissionRequest,
  EventFormField,
  FormFieldOption,
  FormSection,
  ConditionalRule,
  GeoLocationData,
  PollAggregateResult,
} from "@/types/events";
import { eventsApi, resolveEventAssetUrl } from "@/lib/events-api";
import { getStoredToken } from "@/lib/api-client";
import { useAuth } from "@/lib/auth-context";
import {
  getBodySizeClass,
  getFontFamilyCss,
  getHeadingSizeClass,
  getRadiusClass,
  getResolvedTheme,
  normalizeGoogleDriveImageUrl,
  parseVideoEmbedUrl,
  sanitizeRichHtml,
} from "@/lib/form-utils";

const LAYOUT_FIELD_TYPES = [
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

const FILE_UPLOAD_TYPES = [
  "file",
  "pdf_upload",
  "image_upload",
  "document_upload",
  "camera_capture",
  "gallery_upload",
  "geo_photo",
];

function getFieldOptions(f: EventFormField): FormFieldOption[] {
  if (f.field_type === "yes_no" && (!f.options_config || f.options_config.length === 0)) {
    return [
      { label: "Yes", value: "yes" },
      { label: "No", value: "no" },
    ];
  }
  const raw =
    f.options_config && f.options_config.length > 0
      ? f.options_config
      : (f as any).options || (f.validation_config as any)?.options || [];
  if (!Array.isArray(raw)) return [];
  return raw.map((opt: any) =>
    typeof opt === "object" && opt !== null
      ? { label: String(opt.label ?? opt.value ?? ""), value: String(opt.value ?? opt.label ?? "") }
      : { label: String(opt), value: String(opt) }
  );
}

interface DynamicStudentFormRendererProps {
  event: EventItem;
  form: EventFormVersion;
  existingSubmission?: EventSubmissionItem | null;
  pollResults?: PollAggregateResult;
  onSubmitted?: (submission: EventSubmissionItem) => void;
  onCancel?: () => void;
  onViewMySubmission?: () => void;
  isPreviewMode?: boolean;
}

export const DynamicStudentFormRenderer: React.FC<DynamicStudentFormRendererProps> = ({
  event,
  form,
  existingSubmission,
  pollResults: initialPollResults,
  onSubmitted,
  onCancel,
  onViewMySubmission,
  isPreviewMode = false,
}) => {
  const { user } = useAuth();
  const authToken = getStoredToken();

  // Populate initial values from existing submission or field default_value
  const [formValues, setFormValues] = useState<Record<string, any>>(() => {
    const initial: Record<string, any> = {};
    (form.fields || []).forEach((f) => {
      if (f.default_value !== undefined && f.default_value !== null && f.default_value !== "") {
        initial[f.field_key] = f.default_value;
      }
    });
    if (existingSubmission && existingSubmission.values) {
      Object.entries(existingSubmission.values).forEach(([key, valObj]) => {
        initial[key] = valObj?.value !== undefined ? valObj.value : valObj;
      });
    }
    return initial;
  });

  const [uploadedFiles, setUploadedFiles] = useState<
    Array<{
      field_key: string;
      storage_reference: string;
      original_filename: string;
      mime_type: string;
      file_size: number;
      file_url?: string;
    }>
  >(() => {
    if (existingSubmission && existingSubmission.files) {
      return existingSubmission.files.map((f) => ({
        field_key: f.field_key,
        storage_reference: f.storage_reference,
        original_filename: f.original_filename,
        mime_type: f.mime_type,
        file_size: f.file_size,
        file_url: f.file_url,
      }));
    }
    return [];
  });

  const formSettings = form.form_settings || {};
  const hasCustomTheme = Boolean(formSettings.theme);
  const theme = useMemo(() => getResolvedTheme(formSettings.theme), [formSettings.theme]);
  const radiusClass = getRadiusClass(theme.corner_radius);
  const headingSizeClass = getHeadingSizeClass(theme.heading_font_size);
  const bodySizeClass = getBodySizeClass(theme.body_font_size);
  const fontFamilyCss = getFontFamilyCss(theme.font_family);
  const buttonShapeClass =
    theme.button_style === "pill"
      ? "rounded-full"
      : theme.button_style === "outline"
      ? "rounded-xl bg-transparent border-2"
      : radiusClass;
  const cardAppearanceClass =
    theme.card_appearance === "soft"
      ? "shadow-none bg-slate-50/90 dark:bg-[#1b1b1b]"
      : theme.card_appearance === "bordered"
      ? "shadow-none border-2"
      : "shadow-xs";
  const borderStyleClass =
    theme.border_style === "none"
      ? "border-transparent"
      : theme.border_style === "subtle"
      ? "border-slate-100 dark:border-[#242424]"
      : "border-slate-200 dark:border-[#292929]";
  const alignClass =
    theme.content_alignment === "center"
      ? "text-center"
      : "text-left";

  // Track "Other" free-text inputs for choice fields when allow_other is enabled
  const [otherSelected, setOtherSelected] = useState<Record<string, boolean>>(() => {
    const out: Record<string, boolean> = {};
    if (existingSubmission?.values) {
      Object.entries(existingSubmission.values).forEach(([k, valObj]) => {
        const v = valObj?.value !== undefined ? valObj.value : valObj;
        if (typeof v === "string" && v.startsWith("Other:")) {
          out[k] = true;
        } else if (Array.isArray(v) && v.some((x) => typeof x === "string" && x.startsWith("Other:"))) {
          out[k] = true;
        }
      });
    }
    return out;
  });

  const [otherTexts, setOtherTexts] = useState<Record<string, string>>(() => {
    const out: Record<string, string> = {};
    if (existingSubmission?.values) {
      Object.entries(existingSubmission.values).forEach(([k, valObj]) => {
        const v = valObj?.value !== undefined ? valObj.value : valObj;
        if (typeof v === "string" && v.startsWith("Other:")) {
          out[k] = v.slice(6).trim();
        } else if (Array.isArray(v)) {
          const hit = v.find((x) => typeof x === "string" && x.startsWith("Other:"));
          if (typeof hit === "string") out[k] = hit.slice(6).trim();
        }
      });
    }
    return out;
  });

  // Shared conditional rules evaluator for both fields and sections
  const evaluateConditions = (conditions: any, values: Record<string, any>): boolean => {
    if (!conditions) return true;

    let rules: ConditionalRule[] = [];
    let logic = "and";

    if (Array.isArray(conditions)) {
      rules = conditions;
    } else if (typeof conditions === "object" && conditions !== null) {
      rules = conditions.rules || [];
      logic = (conditions.logic || "and").toLowerCase();
    }

    if (!rules || rules.length === 0) return true;

    const matches: boolean[] = [];

    for (const r of rules) {
      const srcKey = r.field || (r as any).field_key;
      const op = (r.operator || "equals").toLowerCase();
      const targetVal = r.value !== undefined ? r.value : r.target_value;
      const action = (r.action || "show").toLowerCase();

      const srcVal = values[srcKey];
      const targetLower = String(targetVal ?? "").trim().toLowerCase();
      let ruleMatched = false;

      if (op === "equals") {
        if (Array.isArray(srcVal)) {
          ruleMatched = srcVal.some((item) => String(item ?? "").trim().toLowerCase() === targetLower);
        } else {
          ruleMatched = String(srcVal ?? "").trim().toLowerCase() === targetLower;
        }
      } else if (op === "not_equals") {
        if (Array.isArray(srcVal)) {
          ruleMatched = srcVal.every((item) => String(item ?? "").trim().toLowerCase() !== targetLower);
        } else {
          ruleMatched = String(srcVal ?? "").trim().toLowerCase() !== targetLower;
        }
      } else if (op === "contains") {
        if (Array.isArray(srcVal)) {
          ruleMatched = srcVal.some((item) => String(item ?? "").toLowerCase().includes(targetLower));
        } else {
          ruleMatched = String(srcVal ?? "").toLowerCase().includes(targetLower);
        }
      } else if (op === "not_contains") {
        if (Array.isArray(srcVal)) {
          ruleMatched = srcVal.every((item) => !String(item ?? "").toLowerCase().includes(targetLower));
        } else {
          ruleMatched = !String(srcVal ?? "").toLowerCase().includes(targetLower);
        }
      } else if (op === "greater_than") {
        ruleMatched = Number(srcVal) > Number(targetVal);
      } else if (op === "less_than") {
        ruleMatched = Number(srcVal) < Number(targetVal);
      } else if (op === "in") {
        const list = (Array.isArray(targetVal) ? targetVal : String(targetVal ?? "").split(",")).map((s) =>
          String(s).trim().toLowerCase()
        );
        if (Array.isArray(srcVal)) {
          ruleMatched = srcVal.some((s) => list.includes(String(s).trim().toLowerCase()));
        } else {
          ruleMatched = list.includes(String(srcVal ?? "").trim().toLowerCase());
        }
      } else if (op === "is_empty") {
        ruleMatched = srcVal === undefined || srcVal === null || srcVal === "" || (Array.isArray(srcVal) && srcVal.length === 0);
      } else if (op === "is_not_empty") {
        ruleMatched = srcVal !== undefined && srcVal !== null && srcVal !== "" && (!Array.isArray(srcVal) || srcVal.length > 0);
      } else {
        ruleMatched = true;
      }

      if (action === "hide" || action === "skip") {
        matches.push(!ruleMatched);
      } else {
        matches.push(ruleMatched);
      }
    }

    if (logic === "or") {
      return matches.some(Boolean);
    }
    return matches.every(Boolean);
  };

  // Sections setup (with dynamic conditional section visibility / skip filtering)
  const rawSections: FormSection[] = useMemo(() => {
    if (form.sections_config && form.sections_config.length > 0) {
      return [...form.sections_config].sort((a, b) => a.order - b.order);
    }
    return [{ id: "default", title: "Registration Details", order: 0 }];
  }, [form.sections_config]);

  // Detect if form uses branching / answer-based routing or multi-step layout
  const hasBranching = useMemo(() => {
    const secHasRules = rawSections.some(
      (s) => Boolean(s.after_section_action && s.after_section_action !== "__next__") || Boolean(s.navigation_rules?.length)
    );
    const fieldHasRoutes = (form.fields || []).some((f) => Boolean(f.validation_config?.go_to_section_on_answer));
    return secHasRules || fieldHasRoutes;
  }, [rawSections, form.fields]);

  const sections: FormSection[] = useMemo(() => {
    const filtered = rawSections.filter((s) => evaluateConditions(s.conditions, formValues));
    return filtered.length > 0 ? filtered : rawSections;
  }, [rawSections, formValues]);

  // Wizard / Branching state
  const isMultiStep = (event.form_layout_mode === "multi_step" || hasBranching) && sections.length > 1;
  const [navigationHistory, setNavigationHistory] = useState<string[]>(() => [
    rawSections[0]?.id || "default",
  ]);
  const currentSectionId = useMemo(() => {
    const last = navigationHistory[navigationHistory.length - 1];
    if (last && sections.some((s) => s.id === last)) return last;
    return sections[0]?.id || "default";
  }, [navigationHistory, sections]);
  const activeStepIndex = Math.max(0, sections.findIndex((s) => s.id === currentSectionId));
  const [livePollResults, setLivePollResults] = useState<PollAggregateResult | undefined>(initialPollResults);

  // Status
  const [uploadingFieldKey, setUploadingFieldKey] = useState<string | null>(null);
  const [capturingGeoKey, setCapturingGeoKey] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [previewSuccess, setPreviewSuccess] = useState<string | null>(null);
  const [submittedData, setSubmittedData] = useState<EventSubmissionItem | null>(null);

  // Field change handler
  const handleFieldChange = (key: string, value: any) => {
    setFormValues((prev) => ({ ...prev, [key]: value }));
  };

  // Checkbox toggle handler (array of values)
  const handleCheckboxToggle = (key: string, optionValue: string) => {
    const currentList: string[] = Array.isArray(formValues[key]) ? formValues[key] : [];
    if (currentList.includes(optionValue)) {
      handleFieldChange(
        key,
        currentList.filter((v) => v !== optionValue)
      );
    } else {
      handleFieldChange(key, [...currentList, optionValue]);
    }
  };

  // Client-side file validation against configured bounds/allowed types
  const validateFileBeforeUpload = (field: EventFormField | undefined, file: File): string | null => {
    const maxMb = Math.min(Number(field?.validation_config?.max_size_mb || 15), 15);
    if (file.size > maxMb * 1024 * 1024) {
      return `'${field?.label || "File"}' exceeds maximum allowed size (${maxMb} MB).`;
    }
    const allowed = field?.validation_config?.allowed_types;
    if (Array.isArray(allowed) && allowed.length > 0) {
      const ext = file.name.includes(".") ? file.name.split(".").pop()?.toLowerCase() || "" : "";
      const normAllowed = allowed.map((t) => String(t).trim().toLowerCase().replace(/^\./, ""));
      const mime = (file.type || "").toLowerCase();
      const matched = normAllowed.some(
        (a) => a === ext || a === mime || (a.endsWith("/*") && mime.startsWith(a.replace("/*", "/")))
      );
      if (!matched) {
        return `File type '.${ext || mime}' is not allowed for '${field?.label || "File"}'. Allowed: ${allowed.join(", ")}`;
      }
    }
    return null;
  };

  // Upload or create temporary preview descriptor without polluting Drive/DB when in Preview mode
  const performFieldFileUpload = async (fieldKey: string, file: File) => {
    if (isPreviewMode) {
      const localUrl = typeof URL !== "undefined" ? URL.createObjectURL(file) : "";
      return {
        storage_reference: `preview_${Date.now()}_${file.name}`,
        original_filename: file.name,
        mime_type: file.type || "application/octet-stream",
        file_size: file.size,
        file_url: localUrl,
      };
    }
    return eventsApi.uploadEventFile(file, {
      eventId: event.id,
      fieldKey,
      uploadScope: "student_submission",
    });
  };

  // Single File upload handler
  const handleFileUpload = async (field: EventFormField, file: File) => {
    const key = field.field_key;
    const preErr = validateFileBeforeUpload(field, file);
    if (preErr) {
      setErrorMessage(preErr);
      return;
    }

    setUploadingFieldKey(key);
    setErrorMessage(null);

    try {
      const res = await performFieldFileUpload(key, file);
      const newFileEntry = {
        field_key: key,
        storage_reference: res.storage_reference,
        original_filename: res.original_filename,
        mime_type: res.mime_type,
        file_size: res.file_size,
        file_url: res.file_url,
      };

      setUploadedFiles((prev) => [
        ...prev.filter((f) => f.field_key !== key),
        newFileEntry,
      ]);
      handleFieldChange(key, {
        storage_reference: res.storage_reference,
        original_filename: res.original_filename,
        file_url: res.file_url,
      });
    } catch (err: any) {
      setErrorMessage(err.message || "Failed to upload file. Please try again.");
    } finally {
      setUploadingFieldKey(null);
    }
  };

  // Multi-file Gallery / Multiple Upload handler
  const handleGalleryFieldUpload = async (field: EventFormField, fileList: FileList) => {
    const key = field.field_key;
    const existingList: any[] = Array.isArray(formValues[key]) ? [...formValues[key]] : [];
    const maxFiles = field.validation_config?.max_files;
    if (maxFiles && existingList.length + fileList.length > maxFiles) {
      setErrorMessage(`'${field.label}' allows at most ${maxFiles} file(s).`);
      return;
    }

    setUploadingFieldKey(key);
    setErrorMessage(null);

    try {
      const addedFileEntries: typeof uploadedFiles = [];

      for (const file of Array.from(fileList)) {
        const preErr = validateFileBeforeUpload(field, file);
        if (preErr) {
          setErrorMessage(preErr);
          continue;
        }
        const res = await performFieldFileUpload(key, file);
        addedFileEntries.push({
          field_key: key,
          storage_reference: res.storage_reference,
          original_filename: res.original_filename,
          mime_type: res.mime_type,
          file_size: res.file_size,
          file_url: res.file_url,
        });
        existingList.push({
          storage_reference: res.storage_reference,
          original_filename: res.original_filename,
          file_url: res.file_url,
        });
      }

      if (addedFileEntries.length > 0) {
        setUploadedFiles((prev) => [...prev, ...addedFileEntries]);
        handleFieldChange(key, existingList);
      }
    } catch (err: any) {
      setErrorMessage(err.message || "Failed to upload files.");
    } finally {
      setUploadingFieldKey(null);
    }
  };

  // Geotag capture handler
  const handleCaptureGeoPhoto = (field: EventFormField, file: File) => {
    const key = field.field_key;
    const preErr = validateFileBeforeUpload(field, file);
    if (preErr) {
      setErrorMessage(preErr);
      return;
    }

    setCapturingGeoKey(key);
    setErrorMessage(null);

    const uploadGeo = async (pos?: GeolocationPosition) => {
      try {
        const res = await performFieldFileUpload(key, file);
        const geoData: GeoLocationData & { file_url?: string } = pos
          ? {
              has_geo: true,
              latitude: Number(pos.coords.latitude.toFixed(6)),
              longitude: Number(pos.coords.longitude.toFixed(6)),
              accuracy: Math.round(pos.coords.accuracy),
              timestamp: new Date(pos.timestamp).toISOString(),
              storage_reference: res.storage_reference,
              original_filename: res.original_filename,
              file_url: res.file_url,
            }
          : {
              has_geo: false,
              timestamp: new Date().toISOString(),
              storage_reference: res.storage_reference,
              original_filename: res.original_filename,
              file_url: res.file_url,
            };

        setUploadedFiles((prev) => [
          ...prev.filter((f) => f.field_key !== key),
          {
            field_key: key,
            storage_reference: res.storage_reference,
            original_filename: res.original_filename,
            mime_type: res.mime_type,
            file_size: res.file_size,
            file_url: res.file_url,
          },
        ]);
        handleFieldChange(key, geoData);
      } catch (err: any) {
        setErrorMessage(err.message || "Failed to upload photo.");
      } finally {
        setCapturingGeoKey(null);
      }
    };

    if (!navigator.geolocation) {
      uploadGeo();
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => uploadGeo(pos),
      (err) => {
        console.warn("Geolocation prompt was denied or unavailable:", err.message);
        uploadGeo();
      },
      { timeout: 10000, enableHighAccuracy: true }
    );
  };

  // Evaluate conditional visibility for a field
  const isFieldVisible = (f: EventFormField): boolean => evaluateConditions(f.conditions, formValues);

  // Shared field validator used for both step navigation and final submission
  const validateFields = (targetFields: EventFormField[], allowedSectionIds?: string[]): string | null => {
    const visibleSectionIds = new Set(allowedSectionIds || sections.map((s) => s.id));
    const fallbackSecId = rawSections[0]?.id || "default";

    for (const f of targetFields) {
      const fSecId = f.section_id || fallbackSecId;
      if (rawSections.some((s) => s.id === fSecId) && !visibleSectionIds.has(fSecId)) continue;
      if (f.enabled === false || !isFieldVisible(f)) continue;
      if (LAYOUT_FIELD_TYPES.includes(f.field_type)) continue;

      const vCfg = f.validation_config || {};
      const customErr = vCfg.custom_error || undefined;
      const val = formValues[f.field_key];
      const isFileField = FILE_UPLOAD_TYPES.includes(f.field_type);
      const hasUploaded = uploadedFiles.some((uf) => uf.field_key === f.field_key);

      if (otherSelected[f.field_key] && !String(otherTexts[f.field_key] || "").trim()) {
        return `Please specify your "Other" answer for '${f.label}'.`;
      }

      if (f.required) {
        if (isFileField && !hasUploaded && (!val || (Array.isArray(val) && val.length === 0))) {
          return customErr || `'${f.label}' is required. Please upload the requested photo or document.`;
        }
        if (f.field_type === "repeatable_group") {
          const entries = Array.isArray(val) ? val : [];
          const min = f.repeatable_config?.min_items || 1;
          if (entries.length < min) {
            return customErr || `'${f.label}' requires at least ${min} entr${min === 1 ? "y" : "ies"}.`;
          }
          for (let i = 0; i < entries.length; i++) {
            for (const subF of f.repeatable_config?.fields || []) {
              if (subF.required && !String(entries[i]?.[subF.field_key] ?? "").trim()) {
                return `Please fill '${subF.label}' for ${f.repeatable_config?.entity_name || "Entry"} #${i + 1}.`;
              }
            }
          }
        } else if (f.field_type === "checkbox" && getFieldOptions(f).length === 0 && !vCfg.allow_other) {
          if (val !== true) {
            return customErr || `'${f.label}' must be checked before continuing.`;
          }
        } else if (f.field_type === "date_range") {
          if (!val?.start || !val?.end) {
            return customErr || `'${f.label}' requires both start and end dates.`;
          }
        } else if (!isFileField) {
          const empty =
            val === undefined ||
            val === null ||
            (typeof val === "string" && !val.trim()) ||
            (Array.isArray(val) && val.length === 0);
          if (empty) {
            return customErr || `'${f.label}' is a required field.`;
          }
        }
      }

      // Bounds & format validation on populated values
      if (val !== undefined && val !== null && val !== "" && (!Array.isArray(val) || val.length > 0)) {
        if (f.field_type === "date_range" && val.start && val.end && val.end < val.start) {
          return customErr || `'${f.label}': End date cannot be earlier than start date.`;
        }
        if (f.field_type === "number" || f.field_type === "numeric_rating" || f.field_type === "custom_scale") {
          const numVal = Number(val);
          if (Number.isNaN(numVal)) {
            return customErr || `'${f.label}' must be a valid number.`;
          }
          if (f.field_type === "number" && vCfg.number_mode === "integer" && !Number.isInteger(numVal)) {
            return customErr || `'${f.label}' must be a whole integer.`;
          }
          if (vCfg.min_val !== undefined && vCfg.min_val !== null && numVal < Number(vCfg.min_val)) {
            return customErr || `'${f.label}' must be at least ${vCfg.min_val}.`;
          }
          if (vCfg.max_val !== undefined && vCfg.max_val !== null && numVal > Number(vCfg.max_val)) {
            return customErr || `'${f.label}' cannot exceed ${vCfg.max_val}.`;
          }
        }
        if (["text", "textarea", "rich_text"].includes(f.field_type)) {
          const sTrim = String(val).trim();
          const sLen = sTrim.length;
          if (vCfg.min_len && sLen > 0 && sLen < Number(vCfg.min_len)) {
            return customErr || `'${f.label}' must be at least ${vCfg.min_len} characters.`;
          }
          if (vCfg.max_len && sLen > Number(vCfg.max_len)) {
            return customErr || `'${f.label}' cannot exceed ${vCfg.max_len} characters.`;
          }
          if (vCfg.regex_pattern && sLen > 0) {
            try {
              const rx = new RegExp(vCfg.regex_pattern);
              if (!rx.test(sTrim)) {
                return customErr || `'${f.label}' does not match the required pattern.`;
              }
            } catch {
              // Ignore invalid regex syntax configured by mistake
            }
          }
        }
        if (f.field_type === "email" && typeof val === "string" && val.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val.trim())) {
          return customErr || `'${f.label}' must be a valid email address.`;
        }
        if (f.field_type === "phone" && typeof val === "string" && val.trim()) {
          const digits = val.replace(/\D/g, "");
          if (digits.length < 7 || digits.length > 15) {
            return customErr || `'${f.label}' must be a valid phone number.`;
          }
        }
        if (f.field_type === "url" && typeof val === "string" && val.trim() && !/^https?:\/\/[^\s]+/i.test(val.trim())) {
          return customErr || `'${f.label}' must start with http:// or https://.`;
        }
        if (["checkbox", "multi_select"].includes(f.field_type) && Array.isArray(val)) {
          if (vCfg.min_selections !== undefined && vCfg.min_selections !== null && val.length < Number(vCfg.min_selections)) {
            return customErr || `'${f.label}' requires at least ${vCfg.min_selections} selection(s).`;
          }
          if (vCfg.max_selections !== undefined && vCfg.max_selections !== null && val.length > Number(vCfg.max_selections)) {
            return customErr || `'${f.label}' allows at most ${vCfg.max_selections} selection(s).`;
          }
        }
        if (["date", "datetime"].includes(f.field_type) && typeof val === "string") {
          const valCmp = val.slice(0, 10);
          if (vCfg.min_date && valCmp < vCfg.min_date) {
            return customErr || `'${f.label}' must be on or after ${vCfg.min_date}.`;
          }
          if (vCfg.max_date && valCmp > vCfg.max_date) {
            return customErr || `'${f.label}' must be on or before ${vCfg.max_date}.`;
          }
        }
        if (f.field_type === "time" && typeof val === "string") {
          const valTime = val.slice(0, 5);
          if (vCfg.min_time && valTime < vCfg.min_time) {
            return customErr || `'${f.label}' must be at or after ${vCfg.min_time}.`;
          }
          if (vCfg.max_time && valTime > vCfg.max_time) {
            return customErr || `'${f.label}' must be at or before ${vCfg.max_time}.`;
          }
        }
      }
    }
    return null;
  };

  // Shared helper resolving option-based branching & section navigation target
  const resolveSectionJumpTarget = (sec: FormSection | undefined, fallbackId: string): string | undefined => {
    if (!sec) return undefined;
    const secFields = (form.fields || [])
      .filter((f) => (f.section_id || fallbackId) === sec.id && f.enabled !== false && isFieldVisible(f))
      .sort((a, b) => (a.display_order ?? 0) - (b.display_order ?? 0));

    let jumpTarget: string | undefined;
    for (const f of secFields) {
      if (!f.validation_config?.go_to_section_on_answer || !f.validation_config?.option_routes) continue;
      const val = formValues[f.field_key];
      if (val === undefined || val === null || val === "") continue;
      const routes = f.validation_config.option_routes;
      const valStr = String(val).trim();
      let matched: string | undefined = routes[valStr];
      if (!matched) {
        const valLower = valStr.toLowerCase();
        const entry = Object.entries(routes).find(([k]) => k.trim().toLowerCase() === valLower);
        matched = entry?.[1];
      }
      if (!matched && valStr.startsWith("Other:") && routes.__other__) {
        matched = routes.__other__;
      }
      if (matched && matched !== "__next__") {
        jumpTarget = matched;
      }
    }

    if (!jumpTarget && Array.isArray(sec.navigation_rules)) {
      for (const nr of sec.navigation_rules) {
        if (nr.target_section_id && evaluateConditions([nr], formValues)) {
          jumpTarget = nr.target_section_id;
          break;
        }
      }
    }

    return jumpTarget || sec.after_section_action;
  };

  // Determine active path of sections traveled from Section 1 using current answers
  const computeActiveSectionPath = (): string[] => {
    if (sections.length <= 1) return sections.map((s) => s.id);
    const orderedIds = sections.map((s) => s.id);
    const fallbackId = rawSections[0]?.id || orderedIds[0];
    const path: string[] = [];
    const seen = new Set<string>();
    let currId: string | null = orderedIds[0] || null;

    while (currId && !seen.has(currId) && path.length <= sections.length) {
      seen.add(currId);
      path.push(currId);
      const currSec = sections.find((s) => s.id === currId);
      if (!currSec) break;

      const jumpTarget = resolveSectionJumpTarget(currSec, fallbackId);

      if (jumpTarget === "__submit__" || jumpTarget === "submit") {
        break;
      } else if (jumpTarget && jumpTarget !== "__next__" && jumpTarget !== "next" && orderedIds.includes(jumpTarget)) {
        currId = jumpTarget;
      } else {
        const curIdx = orderedIds.indexOf(currId);
        currId = curIdx !== -1 && curIdx + 1 < orderedIds.length ? orderedIds[curIdx + 1] : null;
      }
    }
    return path;
  };

  // Resolve next step target for the currently displayed section
  const resolveNextTargetForSection = (sectionId: string): string => {
    const fallbackId = rawSections[0]?.id || sections[0]?.id || "default";
    const sec = sections.find((s) => s.id === sectionId);
    const jumpTarget = resolveSectionJumpTarget(sec, fallbackId);

    if (jumpTarget === "__submit__" || jumpTarget === "submit") {
      return "__submit__";
    }
    if (jumpTarget && jumpTarget !== "__next__" && jumpTarget !== "next" && sections.some((s) => s.id === jumpTarget)) {
      return jumpTarget;
    }
    const curIdx = sections.findIndex((s) => s.id === sectionId);
    if (curIdx !== -1 && curIdx + 1 < sections.length) {
      return sections[curIdx + 1].id;
    }
    return "__submit__";
  };

  // Validate step fields before wizard advance
  const validateStep = (targetSectionId: string): boolean => {
    setErrorMessage(null);
    const targetSection = sections.find((s) => s.id === targetSectionId);
    if (!targetSection) return true;

    const fallbackSecId = rawSections[0]?.id || "default";
    const stepFields = form.fields.filter((f) => (f.section_id || fallbackSecId) === targetSection.id);
    const err = validateFields(stepFields, [targetSection.id]);
    if (err) {
      setErrorMessage(err);
      return false;
    }
    return true;
  };

  // Submit response to Backend (or simulate validation in preview mode)
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setPreviewSuccess(null);

    const activePath = isMultiStep ? computeActiveSectionPath() : undefined;
    const err = validateFields(form.fields || [], activePath);
    if (err) {
      setErrorMessage(err);
      return;
    }

    if (isPreviewMode) {
      setPreviewSuccess(
        formSettings.success_message ||
          "Preview validation passed! Required checks, min/max bounds, and branching rules are working correctly."
      );
      return;
    }

    const payload: EventSubmissionRequest = {
      form_version_id: form.id,
      values: formValues,
      uploaded_files: uploadedFiles.map(({ file_url: _u, ...rest }) => rest),
    };

    setIsSubmitting(true);
    try {
      const res = await eventsApi.submitStudentEvent(event.id, payload);
      if (res.poll_results) {
        setLivePollResults(res.poll_results);
      }
      setSubmittedData(res.submission);
      if (onSubmitted) {
        onSubmitted(res.submission);
      }
    } catch (err: any) {
      setErrorMessage(err.message || "Failed to submit response. Please check your inputs.");
    } finally {
      setIsSubmitting(false);
    }
  };

  // Success Confirmation Screen
  if (submittedData) {
    return (
      <div className="rounded-2xl border border-slate-200 dark:border-[#292929] bg-white dark:bg-[#181818] p-6 sm:p-8 text-center space-y-4 shadow-sm animate-in fade-in zoom-in-95 duration-200">
        <div className="w-16 h-16 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-[#5DD62C] flex items-center justify-center text-3xl mx-auto shadow-inner">
          ✓
        </div>
        <div>
          <h3 className="text-lg font-bold text-slate-900 dark:text-[#F5F5F5]">
            Registration Submitted Successfully!
          </h3>
          <p className="text-xs text-slate-500 dark:text-[#A3A3A3] mt-1">
            {formSettings.success_message || (
              <>
                Your response has been confirmed and saved for{" "}
                <span className="font-semibold text-slate-700 dark:text-slate-300">{formSettings.form_title || event.title}</span>.
              </>
            )}
          </p>
        </div>

        <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#202020] border border-slate-200 dark:border-[#292929] max-w-md mx-auto text-left text-xs space-y-1.5">
          <div className="flex justify-between">
            <span className="text-slate-500">Student:</span>
            <span className="font-semibold text-slate-800 dark:text-[#F5F5F5]">{user?.full_name || "Student"}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">Submission ID:</span>
            <span className="font-mono text-slate-700 dark:text-slate-300 truncate max-w-[200px]">{submittedData.id}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">Form Version:</span>
            <span className="font-semibold text-slate-700 dark:text-slate-300">v{form.version_number}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">Submitted At:</span>
            <span className="font-semibold text-slate-700 dark:text-slate-300">{new Date(submittedData.submitted_at).toLocaleString()}</span>
          </div>
        </div>

        {/* Anonymized Poll Results Summary after submission (only if enabled by Admin/HOD) */}
        {(() => {
          const publicPolls = (form.fields || []).filter(
            (f) => f.field_type === "poll" && f.validation_config?.show_poll_results && livePollResults?.[f.field_key]
          );
          if (publicPolls.length === 0) return null;
          return (
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#202020] border border-slate-200 dark:border-[#292929] max-w-md mx-auto text-left space-y-3">
              <p className="text-xs font-bold text-slate-800 dark:text-[#F5F5F5]">📊 Live Anonymized Poll Results</p>
              {publicPolls.map((pf) => {
                const agg = livePollResults?.[pf.field_key];
                const total = Math.max(agg?.total || 0, 1);
                return (
                  <div key={pf.id} className="space-y-1.5">
                    <p className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                      {pf.label} <span className="text-[10px] text-slate-400 font-normal">({agg?.total || 0} votes)</span>
                    </p>
                    {getFieldOptions(pf).map((opt) => {
                      const cnt = agg?.counts?.[opt.value] || 0;
                      const pct = agg?.total ? Math.round((cnt / total) * 100) : 0;
                      return (
                        <div key={opt.value} className="space-y-0.5">
                          <div className="flex justify-between text-[10px] text-slate-600 dark:text-slate-300">
                            <span>{opt.label}</span>
                            <span className="font-mono font-semibold">{pct}% ({cnt})</span>
                          </div>
                          <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-[#2f2f2f] overflow-hidden">
                            <div className="h-full bg-blue-600 dark:bg-[#5DD62C] rounded-full" style={{ width: `${pct}%` }} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          );
        })()}

        <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
          {onViewMySubmission && (
            <button
              type="button"
              onClick={onViewMySubmission}
              className="px-4 py-2 text-xs font-semibold rounded-xl bg-slate-100 dark:bg-[#252525] hover:bg-slate-200 dark:hover:bg-[#303030] text-slate-800 dark:text-slate-200 cursor-pointer"
            >
              Review My Submission
            </button>
          )}
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="px-4 py-2 text-xs font-semibold rounded-xl bg-blue-600 dark:bg-[#5DD62C] hover:bg-blue-700 dark:hover:bg-[#4cb824] text-white dark:text-black cursor-pointer"
            >
              Back to Events
            </button>
          )}
        </div>
      </div>
    );
  }

  // Active section fields for wizard / branching navigation
  const activeBranchSection = sections.find((s) => s.id === currentSectionId) || sections[0];
  const visibleSections = isMultiStep ? [activeBranchSection].filter(Boolean) : sections;
  const nextBranchTarget = isMultiStep && activeBranchSection ? resolveNextTargetForSection(activeBranchSection.id) : "__submit__";

  return (
    <div
      className={`${radiusClass} p-3 sm:p-5 transition-colors`}
      style={{
        backgroundColor: hasCustomTheme ? theme.background_color : undefined,
        fontFamily: hasCustomTheme ? fontFamilyCss : undefined,
      }}
    >
      <div
        className={`${radiusClass} border ${borderStyleClass} ${cardAppearanceClass} bg-white dark:bg-[#181818] overflow-hidden shadow-xs space-y-6`}
      >
        {/* Top Accent Strip + Optional Theme/Event Poster Banner */}
        <div className="h-2.5 w-full" style={{ backgroundColor: theme.theme_color }} />
        {(theme.banner_image_url || event.banner_image_url || event.poster_url) && (
          <div className="w-full max-h-52 overflow-hidden border-b border-slate-100 dark:border-[#282828] -mt-6">
            <img
              src={resolveEventAssetUrl(
                normalizeGoogleDriveImageUrl(theme.banner_image_url || event.banner_image_url || event.poster_url),
                authToken
              )}
              alt={formSettings.form_title || event.title}
              className="w-full h-40 sm:h-48 object-cover"
            />
          </div>
        )}

        <div className="px-5 sm:px-7 pb-6 pt-1 space-y-6">
          {/* Event / Form Header Card */}
          <div className={`border-b border-slate-100 dark:border-[#282828] pb-5 ${alignClass}`}>
            <div className={`flex items-center gap-2 flex-wrap ${theme.content_alignment === "center" ? "justify-center" : ""}`}>
              {onCancel && (
                <button
                  type="button"
                  onClick={onCancel}
                  className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 cursor-pointer"
                  title="Back"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                  </svg>
                </button>
              )}
              <span
                className="text-[10px] font-bold px-2.5 py-0.5 rounded-full uppercase tracking-wider"
                style={{
                  backgroundColor: `${theme.theme_color}18`,
                  color: theme.theme_color,
                }}
              >
                {event.custom_category || event.category}
              </span>
              {event.mode && (
                <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                  • {event.mode} Mode
                </span>
              )}
              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-[#242424] text-slate-500 dark:text-slate-300 ml-auto">
                CCE Forms
              </span>
            </div>
            <h2 className={`${headingSizeClass} font-bold text-slate-900 dark:text-[#F5F5F5] mt-2`}>
              {formSettings.form_title || event.title}
            </h2>
            {event.subtitle && (
              <p className="text-xs font-medium mt-0.5" style={{ color: theme.theme_color }}>
                {event.subtitle}
              </p>
            )}
            {(formSettings.form_description || event.short_description || event.detailed_description) && (
              <p className={`${bodySizeClass} text-slate-500 dark:text-[#A3A3A3] mt-2 leading-relaxed whitespace-pre-line`}>
                {formSettings.form_description || event.short_description}
                {event.detailed_description && !formSettings.form_description ? `\n${event.detailed_description}` : ""}
              </p>
            )}

            {/* Coherent Event Logistics Summary (Venue, Schedule, Deadline, Meeting, Contact) */}
            {(event.venue || event.event_start_at || event.registration_deadline || event.online_meeting_url || event.meeting_url || event.contact_person) && (
              <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-2.5 p-3 rounded-xl bg-slate-50/90 dark:bg-[#202020]/70 border border-slate-200/80 dark:border-[#2c2c2c] text-left text-[11px]">
                {event.event_start_at && (
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                      📅 Event Schedule
                    </span>
                    <span className="font-semibold text-slate-800 dark:text-slate-200">
                      {new Date(event.event_start_at).toLocaleString()}
                      {event.event_end_at ? ` – ${new Date(event.event_end_at).toLocaleString()}` : ""}
                    </span>
                  </div>
                )}
                {event.registration_deadline && (
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                      ⏳ Registration Closes
                    </span>
                    <span className="font-semibold text-slate-800 dark:text-slate-200">
                      {new Date(event.registration_deadline).toLocaleString()}
                    </span>
                  </div>
                )}
                {event.venue && (
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                      📍 Venue
                    </span>
                    <span className="font-semibold text-slate-800 dark:text-slate-200">{event.venue}</span>
                  </div>
                )}
                {(event.online_meeting_url || event.meeting_url) && (
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                      🔗 Online Link
                    </span>
                    <a
                      href={event.online_meeting_url || event.meeting_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-semibold text-blue-600 dark:text-[#5DD62C] hover:underline break-all"
                    >
                      Join Online Session ↗
                    </a>
                  </div>
                )}
                {(event.contact_person || event.contact_email || event.contact_phone) && (
                  <div className="sm:col-span-2 pt-1 border-t border-slate-200/60 dark:border-[#2e2e2e]">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mr-1.5">
                      Coordinator:
                    </span>
                    <span className="font-semibold text-slate-700 dark:text-slate-200">
                      {[event.contact_person, event.contact_email, event.contact_phone].filter(Boolean).join(" • ")}
                    </span>
                  </div>
                )}
              </div>
            )}

            {(formSettings.custom_instructions || event.instructions) && (
              <div className="mt-3 p-3 rounded-xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200/80 dark:border-blue-900 text-xs text-blue-900 dark:text-blue-200 leading-relaxed whitespace-pre-line text-left">
                <span className="font-bold">📋 Instructions: </span>
                {formSettings.custom_instructions || event.instructions}
              </div>
            )}

            {Array.isArray(event.attachments) && event.attachments.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-2 text-left">
                {event.attachments.map((att, idx) => (
                  <a
                    key={att.id || att.url || idx}
                    href={resolveEventAssetUrl(att.url, authToken, true)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-[#333] bg-slate-50 dark:bg-[#222] text-[11px] font-semibold text-blue-600 dark:text-[#5DD62C] hover:underline"
                  >
                    <span>📎</span>
                    <span>{att.name}</span>
                  </a>
                ))}
              </div>
            )}
          </div>

      {/* Multi-Step Wizard Progress & Section Navigation Pills */}
      {isMultiStep && (formSettings.show_progress_indicator !== false || formSettings.show_section_navigation !== false) && (
        <div className="space-y-2.5">
          {formSettings.show_progress_indicator !== false && (
            <>
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span className="font-semibold text-slate-800 dark:text-slate-200">
                  Section {activeStepIndex + 1} of {sections.length}: {activeBranchSection?.title}
                </span>
                <span className="font-mono text-[11px]">
                  {nextBranchTarget === "__submit__" ? "Final Step" : `${Math.round(((activeStepIndex + 1) / sections.length) * 100)}%`}
                </span>
              </div>
              <div className="w-full bg-slate-100 dark:bg-[#252525] h-1.5 rounded-full overflow-hidden">
                <div
                  className="bg-blue-600 dark:bg-[#5DD62C] h-full transition-all duration-300"
                  style={{ width: `${nextBranchTarget === "__submit__" ? 100 : ((activeStepIndex + 1) / sections.length) * 100}%` }}
                />
              </div>
            </>
          )}
          {formSettings.show_section_navigation !== false && (
            <div className="flex flex-wrap gap-1.5">
              {navigationHistory.map((histSecId, histIdx) => {
                const secObj = sections.find((s) => s.id === histSecId);
                if (!secObj) return null;
                const isCurrent = histIdx === navigationHistory.length - 1;
                return (
                  <button
                    key={`${histSecId}_${histIdx}`}
                    type="button"
                    onClick={() => {
                      if (!isCurrent) {
                        setErrorMessage(null);
                        setNavigationHistory((prev) => prev.slice(0, histIdx + 1));
                      }
                    }}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all cursor-pointer ${
                      isCurrent
                        ? "bg-blue-600 dark:bg-[#5DD62C] text-white dark:text-black"
                        : "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100"
                    }`}
                  >
                    {secObj.title}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Error / Preview Banners */}
      {errorMessage && (
        <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-xs text-rose-800 dark:text-rose-300 font-semibold flex items-center justify-between">
          <span>⚠️ {errorMessage}</span>
          <button type="button" onClick={() => setErrorMessage(null)} className="text-rose-500 cursor-pointer">×</button>
        </div>
      )}
      {previewSuccess && (
        <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-800 dark:text-emerald-300 font-semibold flex items-center justify-between">
          <span>✓ {previewSuccess}</span>
          <button type="button" onClick={() => setPreviewSuccess(null)} className="text-emerald-600 cursor-pointer">×</button>
        </div>
      )}

      {/* Form Fields */}
      <form onSubmit={handleSubmit} className="space-y-6">
        {visibleSections.map((sec) => {
          const fallbackSecId = sections[0]?.id || "default";
          const secFields = form.fields
            .filter((f) => (f.section_id || fallbackSecId) === sec.id && f.enabled !== false && isFieldVisible(f))
            .sort((a, b) => (a.display_order ?? 0) - (b.display_order ?? 0));

          return (
            <div key={sec.id} className="space-y-4 pt-2">
              {!isMultiStep && sections.length > 1 && (
                <div className="pb-1 border-b border-slate-100 dark:border-[#282828]">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                    {sec.title}
                  </h3>
                  {sec.description && (
                    <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">{sec.description}</p>
                  )}
                </div>
              )}

              <div className="space-y-4">
                {secFields.map((f) => {
                  const val = formValues[f.field_key];
                  const fieldOpts = getFieldOptions(f);

                  // 1. Layout & Content Blocks
                  if (LAYOUT_FIELD_TYPES.includes(f.field_type)) {
                    const blockStyle = f.validation_config?.block_style;
                    const mediaCfg = f.validation_config?.media_config;
                    const richHtml = f.validation_config?.rich_html;
                    const textAlign =
                      blockStyle?.alignment === "center"
                        ? "text-center"
                        : blockStyle?.alignment === "right"
                        ? "text-right"
                        : "text-left";
                    const blockFontSize =
                      blockStyle?.font_size === "xl"
                        ? "text-xl sm:text-2xl"
                        : blockStyle?.font_size === "lg"
                        ? "text-base sm:text-lg"
                        : blockStyle?.font_size === "sm"
                        ? "text-xs"
                        : "text-sm";

                    if (f.field_type === "title_block" || f.field_type === "heading") {
                      return (
                        <div key={f.id} className={`pt-2 pb-1 border-b border-slate-100 dark:border-[#262626] ${textAlign}`}>
                          <h3
                            className={`${blockStyle?.font_size ? blockFontSize : headingSizeClass} ${
                              blockStyle?.font_weight === "medium"
                                ? "font-medium"
                                : blockStyle?.font_weight === "semibold"
                                ? "font-semibold"
                                : "font-bold"
                            } text-slate-900 dark:text-white`}
                            style={blockStyle?.text_color ? { color: blockStyle.text_color } : undefined}
                          >
                            {f.label}
                          </h3>
                          {(blockStyle?.subtitle || f.description) && (
                            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                              {blockStyle?.subtitle || f.description}
                            </p>
                          )}
                        </div>
                      );
                    }
                    if (f.field_type === "subheading") {
                      return (
                        <h4
                          key={f.id}
                          className={`text-xs font-semibold text-slate-700 dark:text-slate-300 pt-1 ${textAlign}`}
                          style={blockStyle?.text_color ? { color: blockStyle.text_color } : undefined}
                        >
                          {f.label}
                        </h4>
                      );
                    }
                    if (f.field_type === "description" || f.field_type === "rich_text_block") {
                      const safeHtml = richHtml ? sanitizeRichHtml(richHtml) : "";
                      const variantBox =
                        blockStyle?.variant === "instructions"
                          ? "p-3.5 rounded-xl bg-blue-50/80 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900"
                          : blockStyle?.variant === "note"
                          ? "p-3.5 rounded-xl bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900"
                          : blockStyle?.variant === "announcement"
                          ? "p-3.5 rounded-xl bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900"
                          : "";
                      return (
                        <div
                          key={f.id}
                          className={`${variantBox} ${textAlign} ${blockStyle?.font_size ? blockFontSize : bodySizeClass} text-slate-600 dark:text-slate-300 leading-relaxed space-y-1`}
                          style={blockStyle?.text_color ? { color: blockStyle.text_color } : undefined}
                        >
                          {f.label && (
                            <p className="font-semibold text-slate-800 dark:text-slate-100">{f.label}</p>
                          )}
                          {safeHtml ? (
                            <div
                              className="prose prose-xs dark:prose-invert max-w-none [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_a]:text-blue-600 [&_a]:underline"
                              dangerouslySetInnerHTML={{ __html: safeHtml }}
                            />
                          ) : (
                            f.description && (
                              <p className="whitespace-pre-line text-slate-500 dark:text-slate-400">{f.description}</p>
                            )
                          )}
                        </div>
                      );
                    }
                    if (f.field_type === "divider") {
                      return <hr key={f.id} className="border-slate-200 dark:border-[#292929] my-3" />;
                    }
                    if (f.field_type === "notice") {
                      return (
                        <div key={f.id} className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-300">
                          ⚠️ {f.label}
                        </div>
                      );
                    }
                    if (f.field_type === "image_block") {
                      const imgUrl = normalizeGoogleDriveImageUrl(
                        mediaCfg?.image_url || f.default_value || f.placeholder
                      );
                      if (!imgUrl) return null;
                      const widthPercent = Math.min(100, Math.max(25, Number(mediaCfg?.width_percent || 100)));
                      const justifyClass =
                        mediaCfg?.alignment === "center"
                          ? "mx-auto"
                          : mediaCfg?.alignment === "right"
                          ? "ml-auto"
                          : "mr-auto";
                      return (
                        <div key={f.id} className="py-1">
                          <figure
                            className={`rounded-xl overflow-hidden border border-slate-200 dark:border-[#292929] bg-slate-50 dark:bg-[#1e1e1e] ${justifyClass}`}
                            style={{ width: `${widthPercent}%` }}
                          >
                            <img
                              src={resolveEventAssetUrl(imgUrl, authToken)}
                              alt={mediaCfg?.caption || f.label || "Form Image"}
                              className="w-full max-h-80 object-contain mx-auto"
                            />
                            {(mediaCfg?.caption || f.label) && (
                              <figcaption className="px-3 py-2 text-[11px] text-slate-600 dark:text-slate-300 border-t border-slate-100 dark:border-[#292929]">
                                {mediaCfg?.caption || f.label}
                              </figcaption>
                            )}
                          </figure>
                        </div>
                      );
                    }
                    if (f.field_type === "video_block") {
                      const parsed = parseVideoEmbedUrl(
                        mediaCfg?.video_url || f.default_value || f.placeholder
                      );
                      if (!parsed.valid || !parsed.embedUrl) return null;
                      return (
                        <div
                          key={f.id}
                          className="rounded-xl overflow-hidden border border-slate-200 dark:border-[#292929] bg-slate-50 dark:bg-[#1e1e1e]"
                        >
                          {f.label && (
                            <div className="px-3.5 py-2 border-b border-slate-200 dark:border-[#292929]">
                              <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">{f.label}</p>
                              {(mediaCfg?.video_description || f.description) && (
                                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                                  {mediaCfg?.video_description || f.description}
                                </p>
                              )}
                            </div>
                          )}
                          <div className="aspect-video w-full bg-black">
                            <iframe
                              src={parsed.embedUrl}
                              title={f.label || "Embedded Video"}
                              className="w-full h-full"
                              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                              allowFullScreen
                            />
                          </div>
                        </div>
                      );
                    }
                    if (f.field_type === "pdf_link" && (f.placeholder || f.default_value)) {
                      return (
                        <a
                          key={f.id}
                          href={resolveEventAssetUrl(f.default_value || f.placeholder, authToken, true)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-[#202020] border border-slate-200 dark:border-[#2d2d2d] text-xs font-semibold text-blue-600 dark:text-[#5DD62C] hover:underline"
                        >
                          <span>📄 {f.label}</span>
                          <span>Download PDF ↗</span>
                        </a>
                      );
                    }
                    const safeHtml = richHtml ? sanitizeRichHtml(richHtml) : "";
                    return (
                      <div
                        key={f.id}
                        className={`p-4 rounded-xl bg-blue-50/80 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800 text-xs text-blue-900 dark:text-blue-200 space-y-1.5 ${textAlign}`}
                      >
                        <p className="font-bold flex items-center gap-1.5">
                          <span>ℹ</span>
                          <span>{f.label}</span>
                        </p>
                        {safeHtml ? (
                          <div
                            className="prose prose-xs dark:prose-invert max-w-none [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5"
                            dangerouslySetInnerHTML={{ __html: safeHtml }}
                          />
                        ) : (
                          f.description && (
                            <p className="whitespace-pre-line text-blue-800 dark:text-blue-300 leading-relaxed">
                              {f.description}
                            </p>
                          )
                        )}
                      </div>
                    );
                  }

                  // 2. Standard Input Questions
                  return (
                    <div key={f.id} className="space-y-1.5">
                      <label className="block text-xs font-semibold text-slate-800 dark:text-[#EAEAEA]">
                        {f.label}
                        {f.required && <span className="text-rose-500 ml-1">*</span>}
                      </label>
                      {f.description && (
                        <p className="text-[11px] text-slate-400 dark:text-[#888]">{f.description}</p>
                      )}

                      {/* Dropdown */}
                      {f.field_type === "dropdown" && (
                        <select
                          value={val || ""}
                          onChange={(e) => handleFieldChange(f.field_key, e.target.value)}
                          className="w-full text-xs px-3 py-2.5 rounded-xl border border-slate-200 dark:border-[#2d2d2d] bg-white dark:bg-[#141414] text-slate-900 dark:text-[#F5F5F5] focus:outline-hidden focus:ring-1 focus:ring-blue-500"
                        >
                          <option value="">{f.placeholder || "-- Select an option --"}</option>
                          {fieldOpts.map((opt) => (
                            <option key={opt.value} value={opt.value}>{opt.label}</option>
                          ))}
                        </select>
                      )}

                      {/* Radio (Multiple Choice + optional Other) */}
                      {f.field_type === "radio" && (
                        <div className="space-y-1.5 pt-1">
                          {fieldOpts.map((opt) => (
                            <label key={opt.value} className="flex items-center gap-2.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer p-1.5 rounded-lg hover:bg-slate-50 dark:hover:bg-[#202020]">
                              <input
                                type="radio"
                                name={f.field_key}
                                value={opt.value}
                                checked={!otherSelected[f.field_key] && val === opt.value}
                                onChange={() => {
                                  setOtherSelected((prev) => ({ ...prev, [f.field_key]: false }));
                                  handleFieldChange(f.field_key, opt.value);
                                }}
                                className="text-blue-600 focus:ring-blue-500"
                              />
                              <span>{opt.label}</span>
                            </label>
                          ))}
                          {f.validation_config?.allow_other && (
                            <div className="space-y-1.5 p-1.5 rounded-lg hover:bg-slate-50 dark:hover:bg-[#202020]">
                              <label className="flex items-center gap-2.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                                <input
                                  type="radio"
                                  name={f.field_key}
                                  checked={Boolean(otherSelected[f.field_key])}
                                  onChange={() => {
                                    setOtherSelected((prev) => ({ ...prev, [f.field_key]: true }));
                                    const txt = otherTexts[f.field_key] || "";
                                    handleFieldChange(f.field_key, txt ? `Other: ${txt}` : "__other__");
                                  }}
                                  className="text-blue-600 focus:ring-blue-500"
                                />
                                <span>{f.validation_config?.other_label || "Other"}</span>
                              </label>
                              {otherSelected[f.field_key] && (
                                <input
                                  type="text"
                                  value={otherTexts[f.field_key] || ""}
                                  placeholder="Please specify..."
                                  onChange={(e) => {
                                    const txt = e.target.value;
                                    setOtherTexts((prev) => ({ ...prev, [f.field_key]: txt }));
                                    handleFieldChange(f.field_key, txt.trim() ? `Other: ${txt}` : "__other__");
                                  }}
                                  className="ml-6 w-[calc(100%-1.5rem)] text-xs px-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#2d2d2d] bg-white dark:bg-[#141414]"
                                />
                              )}
                            </div>
                          )}
                        </div>
                      )}

                      {/* Poll Question (Single or Multi-select + Anonymized Results View when allowed) */}
                      {f.field_type === "poll" && (
                        <div className="p-3 rounded-xl border border-slate-200 dark:border-[#2d2d2d] bg-slate-50/40 dark:bg-[#161616] space-y-2">
                          {fieldOpts.map((opt) => {
                            const isMulti = Boolean(f.validation_config?.poll_allow_multiple);
                            const isSelected = isMulti
                              ? Array.isArray(val) && val.includes(opt.value)
                              : !otherSelected[f.field_key] && val === opt.value;
                            const agg = f.validation_config?.show_poll_results ? livePollResults?.[f.field_key] : undefined;
                            const hasVoted = isMulti ? Array.isArray(val) && val.length > 0 : Boolean(val);
                            const optCount = agg?.counts?.[opt.value] || 0;
                            const pct = agg && agg.total > 0 ? Math.round((optCount / agg.total) * 100) : 0;

                            return (
                              <label
                                key={opt.value}
                                className={`block p-2 rounded-xl border transition-all cursor-pointer ${
                                  isSelected
                                    ? "border-blue-500 dark:border-[#5DD62C] bg-blue-50/50 dark:bg-[#5DD62C]/10"
                                    : "border-slate-200 dark:border-[#2a2a2a] bg-white dark:bg-[#141414] hover:border-slate-300"
                                }`}
                              >
                                <div className="flex items-center justify-between gap-2 text-xs">
                                  <div className="flex items-center gap-2">
                                    <input
                                      type={isMulti ? "checkbox" : "radio"}
                                      name={f.field_key}
                                      checked={isSelected}
                                      onChange={() => {
                                        if (isMulti) {
                                          handleCheckboxToggle(f.field_key, opt.value);
                                        } else {
                                          setOtherSelected((prev) => ({ ...prev, [f.field_key]: false }));
                                          handleFieldChange(f.field_key, opt.value);
                                        }
                                      }}
                                      className="text-blue-600 focus:ring-blue-500"
                                    />
                                    <span className="font-semibold text-slate-800 dark:text-slate-200">{opt.label}</span>
                                  </div>
                                  {agg && hasVoted && (
                                    <span className="text-[11px] font-mono text-slate-500">{pct}% ({optCount})</span>
                                  )}
                                </div>
                                {agg && hasVoted && (
                                  <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-[#2a2a2a] overflow-hidden mt-1.5">
                                    <div className="h-full bg-blue-600 dark:bg-[#5DD62C] rounded-full transition-all" style={{ width: `${pct}%` }} />
                                  </div>
                                )}
                              </label>
                            );
                          })}
                          {f.validation_config?.allow_other && (
                            <div className="space-y-1.5 p-1.5 rounded-lg">
                              <label className="flex items-center gap-2.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                                <input
                                  type={f.validation_config?.poll_allow_multiple ? "checkbox" : "radio"}
                                  name={f.field_key}
                                  checked={Boolean(otherSelected[f.field_key])}
                                  onChange={(e) => {
                                    const checked = f.validation_config?.poll_allow_multiple ? e.target.checked : true;
                                    setOtherSelected((prev) => ({ ...prev, [f.field_key]: checked }));
                                    const txt = otherTexts[f.field_key] || "";
                                    if (f.validation_config?.poll_allow_multiple) {
                                      const base = (Array.isArray(val) ? val : []).filter((x: any) => !(typeof x === "string" && (x === "__other__" || x.startsWith("Other:"))));
                                      handleFieldChange(f.field_key, checked ? [...base, txt.trim() ? `Other: ${txt}` : "__other__"] : base);
                                    } else {
                                      handleFieldChange(f.field_key, txt.trim() ? `Other: ${txt}` : "__other__");
                                    }
                                  }}
                                />
                                <span>{f.validation_config?.other_label || "Other"}</span>
                              </label>
                              {otherSelected[f.field_key] && (
                                <input
                                  type="text"
                                  value={otherTexts[f.field_key] || ""}
                                  placeholder="Please specify..."
                                  onChange={(e) => {
                                    const txt = e.target.value;
                                    setOtherTexts((prev) => ({ ...prev, [f.field_key]: txt }));
                                    if (f.validation_config?.poll_allow_multiple) {
                                      const base = (Array.isArray(val) ? val : []).filter((x: any) => !(typeof x === "string" && (x === "__other__" || x.startsWith("Other:"))));
                                      handleFieldChange(f.field_key, [...base, txt.trim() ? `Other: ${txt}` : "__other__"]);
                                    } else {
                                      handleFieldChange(f.field_key, txt.trim() ? `Other: ${txt}` : "__other__");
                                    }
                                  }}
                                  className="ml-6 w-[calc(100%-1.5rem)] text-xs px-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#2d2d2d] bg-white dark:bg-[#141414]"
                                />
                              )}
                            </div>
                          )}
                          {f.validation_config?.show_poll_results && !livePollResults?.[f.field_key] && (
                            <p className="text-[10px] text-slate-400">
                              Anonymized poll percentages will be shown once votes are recorded.
                            </p>
                          )}
                        </div>
                      )}

                      {/* Checkbox (Multi-option group + optional Other, OR single confirmation checkbox) */}
                      {f.field_type === "checkbox" && (
                        fieldOpts.length > 0 || f.validation_config?.allow_other ? (
                          <div className="space-y-1.5 pt-1">
                            {fieldOpts.map((opt) => {
                              const isChecked = Array.isArray(val) && val.includes(opt.value);
                              return (
                                <label key={opt.value} className="flex items-center gap-2.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer p-1.5 rounded-lg hover:bg-slate-50 dark:hover:bg-[#202020]">
                                  <input
                                    type="checkbox"
                                    value={opt.value}
                                    checked={isChecked}
                                    onChange={() => handleCheckboxToggle(f.field_key, opt.value)}
                                    className="rounded text-blue-600 focus:ring-blue-500"
                                  />
                                  <span>{opt.label}</span>
                                </label>
                              );
                            })}
                            {f.validation_config?.allow_other && (
                              <div className="space-y-1.5 p-1.5 rounded-lg hover:bg-slate-50 dark:hover:bg-[#202020]">
                                <label className="flex items-center gap-2.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={Boolean(otherSelected[f.field_key])}
                                    onChange={(e) => {
                                      const checked = e.target.checked;
                                      setOtherSelected((prev) => ({ ...prev, [f.field_key]: checked }));
                                      const baseList = (Array.isArray(val) ? val : []).filter(
                                        (x: any) => !(typeof x === "string" && (x === "__other__" || x.startsWith("Other:")))
                                      );
                                      if (checked) {
                                        const txt = otherTexts[f.field_key] || "";
                                        handleFieldChange(f.field_key, [...baseList, txt.trim() ? `Other: ${txt}` : "__other__"]);
                                      } else {
                                        handleFieldChange(f.field_key, baseList);
                                      }
                                    }}
                                    className="rounded text-blue-600 focus:ring-blue-500"
                                  />
                                  <span>{f.validation_config?.other_label || "Other"}</span>
                                </label>
                                {otherSelected[f.field_key] && (
                                  <input
                                    type="text"
                                    value={otherTexts[f.field_key] || ""}
                                    placeholder="Please specify..."
                                    onChange={(e) => {
                                      const txt = e.target.value;
                                      setOtherTexts((prev) => ({ ...prev, [f.field_key]: txt }));
                                      const baseList = (Array.isArray(val) ? val : []).filter(
                                        (x: any) => !(typeof x === "string" && (x === "__other__" || x.startsWith("Other:")))
                                      );
                                      handleFieldChange(f.field_key, [...baseList, txt.trim() ? `Other: ${txt}` : "__other__"]);
                                    }}
                                    className="ml-6 w-[calc(100%-1.5rem)] text-xs px-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#2d2d2d] bg-white dark:bg-[#141414]"
                                  />
                                )}
                              </div>
                            )}
                          </div>
                        ) : (
                          <label className="flex items-start gap-2.5 text-xs text-slate-700 dark:text-slate-200 cursor-pointer p-3 rounded-xl border border-slate-200 dark:border-[#2d2d2d] bg-slate-50/60 dark:bg-[#161616]">
                            <input
                              type="checkbox"
                              checked={val === true}
                              onChange={(e) => handleFieldChange(f.field_key, e.target.checked)}
                              className="mt-0.5 rounded text-blue-600 dark:text-[#5DD62C] focus:ring-blue-500 cursor-pointer"
                            />
                            <span className="leading-relaxed">I confirm and agree to this requirement</span>
                          </label>
                        )
                      )}

                      {/* Multi-Select Pills */}
                      {f.field_type === "multi_select" && (
                        <div className="flex flex-wrap gap-2 pt-1">
                          {fieldOpts.map((opt) => {
                            const selected = Array.isArray(val) && val.includes(opt.value);
                            return (
                              <button
                                key={opt.value}
                                type="button"
                                onClick={() => handleCheckboxToggle(f.field_key, opt.value)}
                                className={`px-3 py-1.5 rounded-xl border text-xs font-semibold transition-all cursor-pointer ${
                                  selected
                                    ? "border-blue-600 dark:border-[#5DD62C] bg-blue-50 dark:bg-[#5DD62C]/15 text-blue-700 dark:text-[#5DD62C]"
                                    : "border-slate-200 dark:border-[#2d2d2d] bg-white dark:bg-[#141414] text-slate-700 dark:text-slate-300"
                                }`}
                              >
                                {selected ? "✓ " : ""}{opt.label}
                              </button>
                            );
                          })}
                        </div>
                      )}

                      {/* Yes / No Toggle */}
                      {f.field_type === "yes_no" && (
                        <div className="flex gap-2 pt-1">
                          {["yes", "no"].map((choice) => (
                            <button
                              key={choice}
                              type="button"
                              onClick={() => handleFieldChange(f.field_key, choice)}
                              className={`flex-1 py-2 text-xs font-semibold rounded-xl border transition-all cursor-pointer ${
                                val === choice
                                  ? "border-blue-600 dark:border-[#5DD62C] bg-blue-50 dark:bg-[#5DD62C]/10 text-blue-600 dark:text-[#5DD62C]"
                                  : "border-slate-200 dark:border-[#2d2d2d] bg-white dark:bg-[#141414] text-slate-700 dark:text-slate-300"
                              }`}
                            >
                              {choice === "yes" ? "✓ Yes" : "✕ No"}
                            </button>
                          ))}
                        </div>
                      )}

                      {/* Star Rating */}
                      {f.field_type === "star_rating" && (
                        <div className="flex flex-wrap items-center gap-1.5 pt-1">
                          {Array.from({ length: f.rating_config?.max_rating || 5 }, (_, i) => i + 1).map((star) => (
                            <button
                              key={star}
                              type="button"
                              onClick={() => handleFieldChange(f.field_key, star)}
                              className={`text-2xl transition-transform active:scale-125 cursor-pointer ${
                                (Number(val) || 0) >= star ? "text-amber-400" : "text-slate-200 dark:text-[#333]"
                              }`}
                            >
                              ★
                            </button>
                          ))}
                          <span className="text-xs font-semibold text-slate-500 ml-2">
                            {val ? `${val} / ${f.rating_config?.max_rating || 5} Stars` : "Tap to rate"}
                          </span>
                        </div>
                      )}

                      {/* Satisfaction / Difficulty Scale */}
                      {(f.field_type === "satisfaction_rating" || f.field_type === "difficulty_rating") && (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {(f.rating_config?.options ||
                            (f.field_type === "difficulty_rating"
                              ? ["Beginner", "Intermediate", "Advanced"]
                              : ["Poor", "Fair", "Good", "Very Good", "Excellent"])
                          ).map((opt) => (
                            <button
                              key={opt}
                              type="button"
                              onClick={() => handleFieldChange(f.field_key, opt)}
                              className={`px-3 py-1.5 text-xs font-semibold rounded-xl border transition-all cursor-pointer ${
                                val === opt
                                  ? "border-blue-600 dark:border-[#5DD62C] bg-blue-50 dark:bg-[#5DD62C]/10 text-blue-600 dark:text-[#5DD62C]"
                                  : "border-slate-200 dark:border-[#2d2d2d] bg-white dark:bg-[#141414] text-slate-700 dark:text-slate-300"
                              }`}
                            >
                              {opt}
                            </button>
                          ))}
                        </div>
                      )}

                      {/* Numeric Scale / Custom Scale */}
                      {(f.field_type === "numeric_rating" || f.field_type === "custom_scale") && (
                        <div className="space-y-1.5 pt-1">
                          {f.rating_config?.options && f.rating_config.options.length > 0 ? (
                            <div className="flex flex-wrap gap-1.5">
                              {f.rating_config.options.map((opt) => (
                                <button
                                  key={opt}
                                  type="button"
                                  onClick={() => handleFieldChange(f.field_key, opt)}
                                  className={`px-3 py-1.5 text-xs font-semibold rounded-xl border transition-all cursor-pointer ${
                                    val === opt
                                      ? "border-blue-600 dark:border-[#5DD62C] bg-blue-600 dark:bg-[#5DD62C] text-white dark:text-black"
                                      : "border-slate-200 dark:border-[#2d2d2d] bg-white dark:bg-[#141414] text-slate-700 dark:text-slate-300"
                                  }`}
                                >
                                  {opt}
                                </button>
                              ))}
                            </div>
                          ) : (
                            <div className="flex flex-wrap gap-1">
                              {(() => {
                                const minR = f.rating_config?.min_rating ?? (f.field_type === "custom_scale" ? 1 : 0);
                                const maxR = f.rating_config?.max_rating ?? (f.field_type === "custom_scale" ? 5 : 10);
                                return Array.from({ length: Math.max(2, maxR - minR + 1) }, (_, i) => minR + i).map((num) => (
                                  <button
                                    key={num}
                                    type="button"
                                    onClick={() => handleFieldChange(f.field_key, num)}
                                    className={`w-8 h-8 rounded-lg text-xs font-bold border transition-all cursor-pointer ${
                                      val === num
                                        ? "border-blue-600 dark:border-[#5DD62C] bg-blue-600 dark:bg-[#5DD62C] text-white dark:text-black shadow-xs"
                                        : "border-slate-200 dark:border-[#2d2d2d] bg-white dark:bg-[#141414] text-slate-700 dark:text-slate-300"
                                    }`}
                                  >
                                    {num}
                                  </button>
                                ));
                              })()}
                            </div>
                          )}
                          {(f.rating_config?.min_label || f.rating_config?.max_label) && (
                            <div className="flex justify-between text-[10px] text-slate-400">
                              <span>{f.rating_config?.min_label}</span>
                              <span>{f.rating_config?.max_label}</span>
                            </div>
                          )}
                        </div>
                      )}

                      {/* Geo-tagged Photo */}
                      {f.field_type === "geo_photo" && (
                        <div className="p-3.5 rounded-xl border border-slate-200 dark:border-[#2d2d2d] bg-slate-50/50 dark:bg-[#161616] space-y-2">
                          <input
                            type="file"
                            accept="image/*"
                            capture="environment"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (file) handleCaptureGeoPhoto(f, file);
                            }}
                            disabled={capturingGeoKey === f.field_key}
                            className="w-full text-xs text-slate-500 file:mr-2 file:py-1.5 file:px-3 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-blue-50 file:text-blue-700 dark:file:bg-[#252525] dark:file:text-[#5DD62C] cursor-pointer"
                          />
                          {capturingGeoKey === f.field_key && (
                            <p className="text-[11px] text-blue-500 animate-pulse">
                              Capturing photo and requesting verified GPS coordinates...
                            </p>
                          )}
                          {val && typeof val === "object" && (
                            <div className="p-2.5 rounded-lg bg-white dark:bg-[#1d1d1d] border border-slate-200 dark:border-[#2d2d2d] text-[11px] text-slate-600 dark:text-slate-300 space-y-1">
                              {val.has_geo ? (
                                <p className="text-emerald-600 dark:text-[#5DD62C] font-semibold flex items-center gap-1">
                                  <span>✓ Verified Location:</span> {val.latitude}°, {val.longitude}° (±{val.accuracy}m)
                                </p>
                              ) : (
                                <p className="text-amber-500 font-semibold">
                                  ⚠️ Location coordinates unavailable (photo recorded)
                                </p>
                              )}
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-slate-400">
                                  {val.original_filename || "Geo photo"} • {val.timestamp ? new Date(val.timestamp).toLocaleTimeString() : ""}
                                </span>
                                {(val.file_url || val.storage_reference) && (
                                  <a
                                    href={resolveEventAssetUrl(val.file_url || val.storage_reference, authToken, false)}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="text-blue-600 dark:text-[#5DD62C] underline font-semibold"
                                  >
                                    View Photo ↗
                                  </a>
                                )}
                              </div>
                            </div>
                          )}
                        </div>
                      )}

                      {/* Repeatable Group (e.g. Team Members) */}
                      {f.field_type === "repeatable_group" && (
                        <div className="p-3.5 rounded-xl border border-slate-200 dark:border-[#2d2d2d] bg-slate-50/40 dark:bg-[#161616] space-y-3">
                          {(() => {
                            const entries: any[] = Array.isArray(val) && val.length > 0 ? val : [{}];
                            const repCfg = f.repeatable_config || { entity_name: "Entry", fields: [] };
                            const maxItems = repCfg.max_items || 10;

                            return (
                              <div className="space-y-3">
                                {entries.map((entry, eIdx) => (
                                  <div key={eIdx} className="p-3 rounded-xl bg-white dark:bg-[#1c1c1c] border border-slate-200 dark:border-[#2d2d2d] space-y-2.5 shadow-2xs">
                                    <div className="flex items-center justify-between pb-1 border-b border-slate-100 dark:border-[#282828]">
                                      <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                                        {repCfg.entity_name || "Entry"} #{eIdx + 1}
                                      </span>
                                      {entries.length > (repCfg.min_items || 1) && (
                                        <button
                                          type="button"
                                          onClick={() => {
                                            const updated = entries.filter((_, i) => i !== eIdx);
                                            handleFieldChange(f.field_key, updated);
                                          }}
                                          className="text-xs text-rose-500 hover:text-rose-700 cursor-pointer"
                                        >
                                          Remove
                                        </button>
                                      )}
                                    </div>

                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                      {(repCfg.fields || []).map((subF) => {
                                        const subOpts = getFieldOptions(subF);
                                        return (
                                          <div key={subF.field_key}>
                                            <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">
                                              {subF.label} {subF.required && <span className="text-rose-500">*</span>}
                                            </label>
                                            {subF.field_type === "dropdown" && subOpts.length > 0 ? (
                                              <select
                                                value={entry[subF.field_key] || ""}
                                                onChange={(e) => {
                                                  const updatedEntries = [...entries];
                                                  updatedEntries[eIdx] = {
                                                    ...updatedEntries[eIdx],
                                                    [subF.field_key]: e.target.value,
                                                  };
                                                  handleFieldChange(f.field_key, updatedEntries);
                                                }}
                                                className="w-full text-xs px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#2d2d2d] bg-slate-50 dark:bg-[#141414]"
                                              >
                                                <option value="">-- Select --</option>
                                                {subOpts.map((o) => (
                                                  <option key={o.value} value={o.value}>{o.label}</option>
                                                ))}
                                              </select>
                                            ) : (
                                              <input
                                                type={subF.field_type === "email" ? "email" : subF.field_type === "number" ? "number" : "text"}
                                                value={entry[subF.field_key] || ""}
                                                onChange={(e) => {
                                                  const updatedEntries = [...entries];
                                                  updatedEntries[eIdx] = {
                                                    ...updatedEntries[eIdx],
                                                    [subF.field_key]: e.target.value,
                                                  };
                                                  handleFieldChange(f.field_key, updatedEntries);
                                                }}
                                                className="w-full text-xs px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#2d2d2d] bg-slate-50 dark:bg-[#141414]"
                                              />
                                            )}
                                          </div>
                                        );
                                      })}
                                    </div>
                                  </div>
                                ))}

                                {entries.length < maxItems && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      handleFieldChange(f.field_key, [...entries, {}]);
                                    }}
                                    className="w-full py-2 text-xs font-semibold rounded-xl border border-dashed border-slate-300 dark:border-[#333] text-blue-600 dark:text-[#5DD62C] hover:bg-slate-50 dark:hover:bg-[#202020] transition-all cursor-pointer"
                                  >
                                    {repCfg.add_button_text || `+ Add ${repCfg.entity_name || "Entry"}`}
                                  </button>
                                )}
                              </div>
                            );
                          })()}
                        </div>
                      )}

                      {/* Multi-Image Gallery OR Multi-File Upload */}
                      {(f.field_type === "gallery_upload" ||
                        (["file", "pdf_upload", "image_upload", "document_upload"].includes(f.field_type) &&
                          (f.validation_config?.allow_multiple_files || (f.validation_config?.max_files || 1) > 1))) && (
                        <div className="space-y-2">
                          <input
                            type="file"
                            multiple
                            accept={
                              f.field_type === "pdf_upload"
                                ? ".pdf,application/pdf"
                                : f.field_type === "image_upload" || f.field_type === "gallery_upload"
                                ? "image/*"
                                : f.field_type === "document_upload"
                                ? ".pdf,.doc,.docx,.txt"
                                : undefined
                            }
                            onChange={(e) => {
                              if (e.target.files && e.target.files.length > 0) {
                                handleGalleryFieldUpload(f, e.target.files);
                              }
                            }}
                            disabled={uploadingFieldKey === f.field_key}
                            className="w-full text-xs text-slate-500 file:mr-2 file:py-1.5 file:px-3 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-blue-50 file:text-blue-700 dark:file:bg-[#252525] dark:file:text-[#5DD62C] cursor-pointer"
                          />
                          {uploadingFieldKey === f.field_key && (
                            <p className="text-[11px] text-blue-500 animate-pulse">
                              {isPreviewMode ? "Staging preview files..." : "Uploading files to Google Drive..."}
                            </p>
                          )}
                          {Array.isArray(val) && val.length > 0 && (
                            <div className="space-y-1.5">
                              {val.map((item: any, idx: number) => (
                                <div key={idx} className="flex items-center justify-between p-2 rounded-lg bg-slate-50 dark:bg-[#202020] border border-slate-200 dark:border-[#2d2d2d] text-[11px]">
                                  <span className="truncate font-semibold text-emerald-600 dark:text-[#5DD62C]">
                                    ✓ {item.original_filename || `File #${idx + 1}`}
                                  </span>
                                  <div className="flex items-center gap-2 shrink-0">
                                    {(item.file_url || item.storage_reference) && !String(item.storage_reference || "").startsWith("preview_") && (
                                      <a
                                        href={resolveEventAssetUrl(item.file_url || item.storage_reference, authToken, false)}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="text-blue-600 dark:text-[#5DD62C] underline font-semibold"
                                      >
                                        View
                                      </a>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => handleFieldChange(f.field_key, val.filter((_: any, i: number) => i !== idx))}
                                      className="text-rose-500 hover:underline cursor-pointer"
                                    >
                                      Remove
                                    </button>
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )}

                      {/* Single File / PDF / Document / Image / Camera Upload */}
                      {["file", "pdf_upload", "image_upload", "document_upload", "camera_capture"].includes(f.field_type) &&
                        !f.validation_config?.allow_multiple_files &&
                        (f.validation_config?.max_files || 1) <= 1 && (
                        <div className="space-y-1.5">
                          <input
                            type="file"
                            accept={
                              f.field_type === "pdf_upload"
                                ? ".pdf,application/pdf"
                                : f.field_type === "image_upload" || f.field_type === "camera_capture"
                                ? "image/*"
                                : f.field_type === "document_upload"
                                ? ".pdf,.doc,.docx,.txt"
                                : undefined
                            }
                            capture={f.field_type === "camera_capture" ? "environment" : undefined}
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (file) handleFileUpload(f, file);
                            }}
                            disabled={uploadingFieldKey === f.field_key}
                            className="w-full text-xs text-slate-500 file:mr-2 file:py-1.5 file:px-3 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-blue-50 file:text-blue-700 dark:file:bg-[#252525] dark:file:text-[#5DD62C] cursor-pointer"
                          />
                          {uploadingFieldKey === f.field_key && (
                            <p className="text-[11px] text-blue-500 animate-pulse">
                              {isPreviewMode ? "Staging preview file..." : "Uploading file securely to Google Drive..."}
                            </p>
                          )}
                          {val && !Array.isArray(val) && (
                            <div className="flex items-center justify-between text-[11px] text-emerald-600 dark:text-[#5DD62C] font-semibold">
                              <span>
                                ✓ {isPreviewMode ? "Preview attached" : "Uploaded"}: {typeof val === "object" ? val.original_filename : String(val)}
                              </span>
                              {(val.file_url || val.storage_reference) && !String(val.storage_reference || "").startsWith("preview_") && (
                                <a
                                  href={resolveEventAssetUrl(typeof val === "object" ? (val.file_url || val.storage_reference) : val, authToken, true)}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-blue-600 dark:text-[#5DD62C] underline"
                                >
                                  View / Download ↗
                                </a>
                              )}
                            </div>
                          )}
                        </div>
                      )}

                      {/* Date Range */}
                      {f.field_type === "date_range" && (
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="block text-[10px] text-slate-400 mb-0.5">From Date</label>
                            <input
                              type="date"
                              value={val?.start || ""}
                              onChange={(e) => handleFieldChange(f.field_key, { ...(val || {}), start: e.target.value })}
                              className="w-full text-xs px-3 py-2 rounded-xl border border-slate-200 dark:border-[#2d2d2d] bg-white dark:bg-[#141414] text-slate-900 dark:text-[#F5F5F5]"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] text-slate-400 mb-0.5">To Date</label>
                            <input
                              type="date"
                              value={val?.end || ""}
                              onChange={(e) => handleFieldChange(f.field_key, { ...(val || {}), end: e.target.value })}
                              className="w-full text-xs px-3 py-2 rounded-xl border border-slate-200 dark:border-[#2d2d2d] bg-white dark:bg-[#141414] text-slate-900 dark:text-[#F5F5F5]"
                            />
                          </div>
                        </div>
                      )}

                      {/* Long Textarea / Rich Text */}
                      {(f.field_type === "textarea" || f.field_type === "rich_text") && (
                        <textarea
                          rows={f.field_type === "rich_text" ? 5 : 3}
                          value={val || ""}
                          placeholder={f.placeholder || "Enter your detailed response..."}
                          onChange={(e) => handleFieldChange(f.field_key, e.target.value)}
                          className="w-full text-xs px-3 py-2.5 rounded-xl border border-slate-200 dark:border-[#2d2d2d] bg-white dark:bg-[#141414] text-slate-900 dark:text-[#F5F5F5] focus:outline-hidden focus:ring-1 focus:ring-blue-500"
                        />
                      )}

                      {/* Standard text, number, email, phone, url, date, time, datetime */}
                      {![
                        "dropdown", "radio", "poll", "checkbox", "multi_select", "yes_no",
                        "star_rating", "satisfaction_rating", "difficulty_rating", "numeric_rating", "custom_scale",
                        "geo_photo", "repeatable_group", "gallery_upload", "file", "pdf_upload",
                        "image_upload", "document_upload", "camera_capture", "date_range", "textarea", "rich_text",
                      ].includes(f.field_type) && (
                        <input
                          type={
                            f.field_type === "number"
                              ? "number"
                              : f.field_type === "email"
                              ? "email"
                              : f.field_type === "url"
                              ? "url"
                              : f.field_type === "phone"
                              ? "tel"
                              : f.field_type === "date"
                              ? "date"
                              : f.field_type === "time"
                              ? "time"
                              : f.field_type === "datetime"
                              ? "datetime-local"
                              : "text"
                          }
                          step={
                            f.field_type === "number"
                              ? f.validation_config?.number_mode === "integer"
                                ? "1"
                                : "any"
                              : undefined
                          }
                          min={
                            f.field_type === "date" || f.field_type === "datetime"
                              ? f.validation_config?.min_date
                              : f.field_type === "time"
                              ? f.validation_config?.min_time
                              : f.field_type === "number"
                              ? f.validation_config?.min_val
                              : undefined
                          }
                          max={
                            f.field_type === "date" || f.field_type === "datetime"
                              ? f.validation_config?.max_date
                              : f.field_type === "time"
                              ? f.validation_config?.max_time
                              : f.field_type === "number"
                              ? f.validation_config?.max_val
                              : undefined
                          }
                          value={val ?? ""}
                          placeholder={f.placeholder || "Enter value..."}
                          onChange={(e) => handleFieldChange(f.field_key, e.target.value)}
                          className="w-full text-xs px-3 py-2.5 rounded-xl border border-slate-200 dark:border-[#2d2d2d] bg-white dark:bg-[#141414] text-slate-900 dark:text-[#F5F5F5] focus:outline-hidden focus:ring-1 focus:ring-blue-500"
                        />
                      )}

                      {(f.help_text || f.validation_config?.help_text) && (
                        <p className="text-[10px] text-slate-400 dark:text-[#777] pt-0.5">
                          💡 {f.help_text || f.validation_config?.help_text}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}

        {/* Wizard Navigation / Form Submit Buttons */}
        <div className="pt-4 border-t border-slate-100 dark:border-[#282828] flex items-center justify-between">
          <div>
            {onCancel && (
              <button
                type="button"
                onClick={onCancel}
                className="px-4 py-2 text-xs font-semibold text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            {isMultiStep && formSettings.show_section_navigation !== false && navigationHistory.length > 1 && (
              <button
                type="button"
                onClick={() => {
                  setErrorMessage(null);
                  setNavigationHistory((prev) => (prev.length > 1 ? prev.slice(0, -1) : prev));
                }}
                className="px-4 py-2 text-xs font-semibold rounded-xl border border-slate-300 dark:border-[#333] bg-white dark:bg-[#202020] text-slate-700 dark:text-slate-300 cursor-pointer"
              >
                ← Back
              </button>
            )}

            {isMultiStep && formSettings.show_section_navigation !== false && nextBranchTarget !== "__submit__" ? (
              <button
                type="button"
                onClick={() => {
                  if (activeBranchSection && validateStep(activeBranchSection.id)) {
                    const resolved = resolveNextTargetForSection(activeBranchSection.id);
                    if (resolved === "__submit__") return;
                    setNavigationHistory((prev) =>
                      prev[prev.length - 1] === resolved || prev.includes(resolved) ? prev : [...prev, resolved]
                    );
                  }
                }}
                className={`px-5 py-2 text-xs font-semibold ${buttonShapeClass} cursor-pointer shadow-xs`}
                style={
                  theme.button_style === "outline"
                    ? { borderColor: theme.theme_color, color: theme.theme_color }
                    : { backgroundColor: theme.theme_color, color: "#ffffff" }
                }
              >
                Next Step →
              </button>
            ) : (
              <button
                type="submit"
                disabled={isSubmitting}
                className={`${buttonShapeClass} font-semibold text-xs px-6 py-2.5 shadow-2xs active:scale-95 transition-all cursor-pointer disabled:opacity-50 min-h-[38px] flex items-center gap-2`}
                style={
                  theme.button_style === "outline"
                    ? { borderColor: theme.theme_color, color: theme.theme_color }
                    : { backgroundColor: theme.theme_color, color: "#ffffff" }
                }
              >
                {isSubmitting ? (
                  <>
                    <svg className="animate-spin h-3.5 w-3.5" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
                    </svg>
                    Submitting...
                  </>
                ) : isPreviewMode ? (
                  "Test Form Validation (Preview)"
                ) : existingSubmission ? (
                  "Update My Submission"
                ) : (
                  formSettings.submit_button_label || "Submit Registration"
                )}
              </button>
            )}
          </div>
        </div>
      </form>
        </div>
      </div>
    </div>
  );
};
