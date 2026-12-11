"use client";

import React, { useState, useEffect, useRef, useMemo } from "react";
import { PGPAComponentResponse, AchievementCreate, SemesterResponse } from "@/types/achievement";
import { StudentSubmissionRequestItem } from "@/types/component-requests";
import { api } from "@/lib/api-client";
import { formatSemester } from "@/lib/format-semester";
import { ComponentIcon } from "@/components/component-requests/ComponentIconBadge";
import { Calendar, CheckCircle2, Lock } from "lucide-react";

interface SubmitAchievementModalProps {
  isOpen: boolean;
  onClose: () => void;
  components: PGPAComponentResponse[];
  initialComponentId?: string | null;
  initialSemesterId?: string | null;
  lockedRequest?: StudentSubmissionRequestItem | null;
  token?: string | null;
  onSubmit: (
    data: AchievementCreate,
    evidenceFile: File | null,
    submitImmediately: boolean,
    categorizedFiles?: { file: File; category: string }[]
  ) => Promise<void>;
}

export interface SubmitAchievementFormContentProps {
  components: PGPAComponentResponse[];
  initialComponentId?: string | null;
  initialSemesterId?: string | null;
  lockedRequest?: StudentSubmissionRequestItem | null;
  token?: string | null;
  onSubmit: (
    data: AchievementCreate,
    evidenceFile: File | null,
    submitImmediately: boolean,
    categorizedFiles?: { file: File; category: string }[]
  ) => Promise<void>;
  onClose?: () => void;
  isModal?: boolean;
}

type FormContentProps = SubmitAchievementFormContentProps;

const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MiB

const formatFileSize = (bytes: number): string => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
};

// ==============================================================================
// Authoritative Evaluation & Rubric Helpers
// ==============================================================================

// Table 7.1 Clubs & Cells Point Allocation
export const calculateTable71Points = (roleCategory: string, eventLevel?: string): number => {
  const cat = (roleCategory || "").trim().toLowerCase();
  const lvl = (eventLevel || "").trim().toLowerCase();

  if (cat.includes("magic")) return 200;
  if (cat.includes("coordinator")) return 200;
  if (cat.includes("volunteer")) return 100;
  if (cat.includes("member") && !cat.includes("participation") && !cat.includes("winner")) return 100;

  if (cat.includes("winner")) {
    if (lvl.includes("other country")) return 700;
    if (lvl.includes("international")) return 600;
    if (lvl.includes("national")) return 500;
    if (lvl.includes("state")) return 300;
    return 200; // Within College
  }

  if (cat.includes("participation") || cat.includes("participant") || cat.includes("event")) {
    if (lvl.includes("other country")) return 500;
    if (lvl.includes("international")) return 400;
    if (lvl.includes("national")) return 300;
    if (lvl.includes("state")) return 200;
    return 100; // Within College
  }

  return 100;
};

// Table 8.1 Sports & Games Point Calculation
export const calculateTable81Points = (
  position: string,
  competitionLevel: string
): { points: number; criteriaPending: boolean } => {
  const pos = (position || "").trim().toLowerCase();
  const lvl = (competitionLevel || "").trim().toLowerCase();

  let levelKey: "sports_day" | "au_zonal_district" | "au_intl_state" | "national_south_univ" | null = null;
  if (lvl.includes("sports day") || lvl.includes("intra")) {
    levelKey = "sports_day";
  } else if (lvl.includes("zonal") || lvl.includes("district")) {
    levelKey = "au_zonal_district";
  } else if (lvl.includes("state") || lvl.includes("international")) {
    levelKey = "au_intl_state";
  } else if (lvl.includes("national") || lvl.includes("south university")) {
    levelKey = "national_south_univ";
  } else if (lvl.includes("all india")) {
    return { points: 0, criteriaPending: true };
  }

  let posKey: "gold" | "silver" | "bronze" | "participation" | null = null;
  if (pos.includes("gold") || pos.includes("first") || pos.includes("1st")) {
    posKey = "gold";
  } else if (pos.includes("silver") || pos.includes("second") || pos.includes("2nd")) {
    posKey = "silver";
  } else if (pos.includes("bronze") || pos.includes("third") || pos.includes("3rd")) {
    posKey = "bronze";
  } else if (pos.includes("participat")) {
    posKey = "participation";
  }

  const table: Record<string, Record<string, number>> = {
    gold: { sports_day: 20, au_zonal_district: 65, au_intl_state: 100, national_south_univ: 115 },
    silver: { sports_day: 15, au_zonal_district: 50, au_intl_state: 80, national_south_univ: 95 },
    bronze: { sports_day: 10, au_zonal_district: 35, au_intl_state: 40, national_south_univ: 60 },
    participation: { sports_day: 5, au_zonal_district: 25, au_intl_state: 30, national_south_univ: 30 },
  };

  if (posKey && levelKey && table[posKey] && table[posKey][levelKey] !== undefined) {
    return { points: table[posKey][levelKey], criteriaPending: false };
  }

  return { points: 0, criteriaPending: true };
};


// Table B Score/GPA to Grade Mapping
export const scoreToGradeTableB = (score: number): { grade: string; points: number } => {
  if (score >= 9.0) return { grade: "O", points: 10 };
  if (score >= 7.0) return { grade: "A+", points: 9 };
  if (score >= 4.0) return { grade: "A", points: 7 };
  if (score >= 2.0) return { grade: "B+", points: 5 };
  if (score >= 1.0) return { grade: "B", points: 3 };
  return { grade: "C", points: 1 };
};

export const SubmitAchievementFormContent: React.FC<FormContentProps> = ({
  components,
  initialComponentId,
  initialSemesterId,
  lockedRequest = null,
  token,
  onSubmit,
  onClose,
  isModal = true,
}) => {
  const effectiveInitialComponentId = lockedRequest?.component_id || initialComponentId || "";
  const effectiveInitialSemesterId = lockedRequest?.semester_id || initialSemesterId || "";
  const isRequestLocked = Boolean(lockedRequest);

  const [componentId, setComponentId] = useState<string>(
    () => effectiveInitialComponentId || components[0]?.id || ""
  );
  const [activeComponents, setActiveComponents] = useState<PGPAComponentResponse[]>(components);
  const [semesters, setSemesters] = useState<SemesterResponse[]>([]);
  const [semesterLoading, setSemesterLoading] = useState<boolean>(true);
  const [semesterId, setSemesterId] = useState<string>("");

  // Component-specific form state fields
  // 1. Academics
  const [gpa, setGpa] = useState<string>("");

  // 2. Clubs & Cells
  const [clubName, setClubName] = useState<string>("");
  const [clubRoleCategory, setClubRoleCategory] = useState<string>("Member");
  const [clubEventLevel, setClubEventLevel] = useState<string>("Within College");
  const [clubActivityTitle, setClubActivityTitle] = useState<string>("");
  const [clubDate, setClubDate] = useState<string>(() => new Date().toISOString().split("T")[0]);

  // 3. Skillrack
  const [skillrackPoints, setSkillrackPoints] = useState<string>("");
  const [skillrackMilestone, setSkillrackMilestone] = useState<string>("");
  const [skillrackDate, setSkillrackDate] = useState<string>(() => new Date().toISOString().split("T")[0]);

  // 4. AMCAT
  const [amcatScore, setAmcatScore] = useState<string>("");
  const [amcatTitle, setAmcatTitle] = useState<string>("");
  const [amcatDate, setAmcatDate] = useState<string>(() => new Date().toISOString().split("T")[0]);

  // 5. Internship
  const [internCompany, setInternCompany] = useState<string>("");
  const [internClassification, setInternClassification] = useState<string>("Core / with stipend");
  const [internDomain, setInternDomain] = useState<string>("");
  const [internDuration, setInternDuration] = useState<string>("8 Weeks");
  const [internPerformanceGrade, setInternPerformanceGrade] = useState<string>("O");
  const [internDate, setInternDate] = useState<string>(() => new Date().toISOString().split("T")[0]);

  // 6. Sairam SDG Action Programme
  const [sapCategory, setSapCategory] = useState<string>("16h Drill (40 pts)");
  const [sapPoints, setSapPoints] = useState<string>("40");
  const [sapTitle, setSapTitle] = useState<string>("");
  const [sapDate, setSapDate] = useState<string>(() => new Date().toISOString().split("T")[0]);

  // 7. Sairam Innovation Eco-System
  const [innovEventName, setInnovEventName] = useState<string>("Innovathon");
  const [innovCategory, setInnovCategory] = useState<string>("SDG wise winners 51 teams");
  const [innovTitle, setInnovTitle] = useState<string>("");
  const [innovDate, setInnovDate] = useState<string>(() => new Date().toISOString().split("T")[0]);

  // 8. SAIL
  const [sailPoints, setSailPoints] = useState<string>("");
  const [sailModule, setSailModule] = useState<string>("");
  const [sailDate, setSailDate] = useState<string>(() => new Date().toISOString().split("T")[0]);

  // 9. Sports & Games
  const [sportName, setSportName] = useState<string>("");
  const [sportCompetitionName, setSportCompetitionName] = useState<string>("");
  const [sportLevel, setSportLevel] = useState<string>("Sports Day (Intra-College)");
  const [sportPosition, setSportPosition] = useState<string>("Participation");
  const [sportDate, setSportDate] = useState<string>(() => new Date().toISOString().split("T")[0]);

  // 10. Online Certifications
  const [onlineCourse, setOnlineCourse] = useState<string>("");
  const [onlineProvider, setOnlineProvider] = useState<string>("IITB Spoken Tutorials");
  const [onlineCustomProvider, setOnlineCustomProvider] = useState<string>("");
  const [onlineDate, setOnlineDate] = useState<string>(() => new Date().toISOString().split("T")[0]);

  // 11. NPTEL
  const [nptelCourse, setNptelCourse] = useState<string>("");
  const [nptelDuration, setNptelDuration] = useState<string>("12 Weeks");
  const [nptelCategory, setNptelCategory] = useState<string>("Elite (60-74%)");
  const [nptelScore, setNptelScore] = useState<string>("");
  const [nptelDate, setNptelDate] = useState<string>(() => new Date().toISOString().split("T")[0]);

  // 12. GATE
  const [gateRegNumber, setGateRegNumber] = useState<string>("");
  const [gateCategory, setGateCategory] = useState<string>("Score (>400)");
  const [gateScore, setGateScore] = useState<string>("");
  const [gateDate, setGateDate] = useState<string>(() => new Date().toISOString().split("T")[0]);

  // 13. Scouts for SDGs
  const [scoutsCategory, setScoutsCategory] = useState<string>("Service (20 hrs)");
  const [scoutsHours, setScoutsHours] = useState<string>("20");
  const [scoutsTitle, setScoutsTitle] = useState<string>("");
  const [scoutsDate, setScoutsDate] = useState<string>(() => new Date().toISOString().split("T")[0]);

  // 14. FIT INDIA
  const [fitIndiaTitle, setFitIndiaTitle] = useState<string>("");
  const [fitIndiaScore, setFitIndiaScore] = useState<string>("");
  const [fitIndiaDate, setFitIndiaDate] = useState<string>(() => new Date().toISOString().split("T")[0]);

  // Evidence PDF file state
  const [evidenceFile, setEvidenceFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Internship Two-Document Upload State (Offer Letter + Completion Certificate)
  const [offerLetterFile, setOfferLetterFile] = useState<File | null>(null);
  const [offerLetterError, setOfferLetterError] = useState<string | null>(null);
  const offerLetterInputRef = useRef<HTMLInputElement>(null);
  const [completionCertFile, setCompletionCertFile] = useState<File | null>(null);
  const [completionCertError, setCompletionCertError] = useState<string | null>(null);
  const completionCertInputRef = useRef<HTMLInputElement>(null);

  // Certificate Status (Three clear options: uploaded, yet_to_receive, not_provided)
  const [certificateStatus, setCertificateStatus] = useState<"uploaded" | "yet_to_receive" | "not_provided">("uploaded");
  // Additional Remarks (Optional multiline textarea)
  const [remarks, setRemarks] = useState<string>("");

  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [submissionStep, setSubmissionStep] = useState<string>("");
  const [error, setError] = useState<string | null>(null);
  const [isDefaultDisabled, setIsDefaultDisabled] = useState<boolean>(false);
  const [defaultSemesterName, setDefaultSemesterName] = useState<string>("");

  // Load available semesters on mount (force fresh enabled-only list with default semester first)
  useEffect(() => {
    let isMounted = true;
    setSemesterLoading(true);
    const authToken = token || (typeof window !== "undefined" ? localStorage.getItem("cce_achieve_token") : null);
    api.studentGetSemesters(authToken, true)
      .then(async (sems) => {
        if (!isMounted) return;
        let allSems = sems || [];

        // Resilience fallback: If studentGetSemesters returned empty, fetch default semester directly
        if (allSems.length === 0) {
          try {
            const defSem = await api.getDefaultSemester(authToken);
            if (defSem && defSem.id) {
              allSems = [defSem];
            }
          } catch {
            // ignore
          }
        }

        const defaultSem = allSems.find((s) => s.is_default);
        const defaultDisabled = Boolean(
          !lockedRequest && defaultSem && !defaultSem.is_enabled
        );
        setIsDefaultDisabled(defaultDisabled);
        setDefaultSemesterName(defaultSem?.display_name || "Configured Default");

        // Filter out disabled semesters so they cannot be selected
        const enabledSems = allSems.filter((s) => s.is_enabled !== false);
        // Sort enabled semesters: Default semester first, followed by others in numerical order
        const sortedEnabledSems = [...enabledSems].sort((a, b) => {
          if (a.is_default && !b.is_default) return -1;
          if (!a.is_default && b.is_default) return 1;
          return a.semester_number - b.semester_number;
        });

        // If arriving via a locked submission request, ensure its target semester is present
        if (
          lockedRequest &&
          !sortedEnabledSems.some((s) => s.id === lockedRequest.semester_id)
        ) {
          sortedEnabledSems.unshift({
            id: lockedRequest.semester_id,
            semester_number: lockedRequest.semester_number,
            display_name: lockedRequest.semester_display_name,
            is_enabled: lockedRequest.semester_is_enabled,
          });
        }

        setSemesters(sortedEnabledSems);

        if (defaultDisabled) {
          // If default semester is disabled, pause submissions and do not preselect
          setSemesterId("");
        } else if (sortedEnabledSems.length > 0) {
          // Prioritize locked/initial semester when arriving from a Component Submission Request
          if (
            effectiveInitialSemesterId &&
            sortedEnabledSems.some((s) => s.id === effectiveInitialSemesterId)
          ) {
            setSemesterId(effectiveInitialSemesterId);
          } else if (defaultSem && defaultSem.is_enabled) {
            setSemesterId(defaultSem.id);
          } else {
            setSemesterId(sortedEnabledSems[0].id);
          }
        } else {
          setSemesterId("");
        }
      })
      .catch((err) => {
        console.error("Failed to load available semesters:", err);
      })
      .finally(() => {
        if (isMounted) setSemesterLoading(false);
      });
    return () => {
      isMounted = false;
    };
  }, [token, effectiveInitialSemesterId, lockedRequest]);

  // When semesterId changes, load components and availability for that semester
  useEffect(() => {
    if (!semesterId) return;
    let isMounted = true;
    const authToken = token || (typeof window !== "undefined" ? localStorage.getItem("cce_achieve_token") : null);
    api.getComponents(semesterId, authToken)
      .then((comps) => {
        if (!isMounted) return;
        setActiveComponents(comps);
        const preferredComp = lockedRequest?.component_id || initialComponentId;
        if (preferredComp && comps.some((c) => c.id === preferredComp)) {
          setComponentId(preferredComp);
        } else if (comps.length > 0 && !comps.some((c) => c.id === componentId)) {
          setComponentId(comps[0].id);
        }
      })
      .catch((err) => {
        console.error("Failed to load components for semester:", err);
      });
    return () => {
      isMounted = false;
    };
  }, [semesterId, token, lockedRequest, initialComponentId]);

  const currentComponent = useMemo(() => {
    return activeComponents.find((c) => c.id === componentId) || activeComponents[0] || components[0];
  }, [activeComponents, componentId, components]);

  const pdfRequirement = currentComponent?.pdf_requirement || (currentComponent?.pdf_required ? "required" : "optional");
  const isPdfRequired = pdfRequirement === "required";
  const isPdfDisabled = pdfRequirement === "disabled";
  const allowOtherEvidence = currentComponent?.allow_other_evidence_types ?? false;

  const isComponentLocked = useMemo(() => {
    if (!currentComponent) return false;
    return currentComponent.is_enabled_for_semester === false || currentComponent.submission_mode === "hod_excel_import";
  }, [currentComponent]);

  const currentSlug = currentComponent?.slug?.toLowerCase() || "";
  const selectedSemester = semesters.find((s) => s.id === semesterId);

  // Clean reinitialization when componentId changes
  useEffect(() => {
    setError(null);
    setFileError(null);
    setOfferLetterError(null);
    setCompletionCertError(null);
    setCertificateStatus("uploaded");
    setRemarks("");
  }, [componentId]);

  const validatePdfFile = (file: File, label: string): string | null => {
    const isPdf = file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
    if (!isPdf) return `${label} must be a valid PDF file.`;
    if (file.size > MAX_FILE_SIZE_BYTES) return `${label} exceeds the 5 MB size limit.`;
    return null;
  };

  const handleInternshipFileSelect = (
    kind: "offer_letter" | "completion_certificate",
    file: File | null
  ) => {
    if (kind === "offer_letter") {
      if (!file) {
        setOfferLetterFile(null);
        setOfferLetterError(null);
        return;
      }
      const err = validatePdfFile(file, "Offer Letter");
      if (err) {
        setOfferLetterError(err);
        setOfferLetterFile(null);
        return;
      }
      setOfferLetterError(null);
      setOfferLetterFile(file);
    } else {
      if (!file) {
        setCompletionCertFile(null);
        setCompletionCertError(null);
        return;
      }
      const err = validatePdfFile(file, "Completion Certificate");
      if (err) {
        setCompletionCertError(err);
        setCompletionCertFile(null);
        return;
      }
      setCompletionCertError(null);
      setCompletionCertFile(file);
    }
  };

  // Sync SAP points default when SAP category changes
  useEffect(() => {
    if (sapCategory.includes("10 pts")) setSapPoints("10");
    else if (sapCategory.includes("15 pts")) setSapPoints("15");
    else if (sapCategory.includes("30 pts")) setSapPoints("30");
    else if (sapCategory.includes("40 pts")) setSapPoints("40");
    else if (sapCategory.includes("75 pts")) setSapPoints("75");
  }, [sapCategory]);

  // Table 7.1 Calculated points for Clubs & Cells
  const clubsCalculatedPoints = useMemo(() => {
    return calculateTable71Points(clubRoleCategory, clubEventLevel);
  }, [clubRoleCategory, clubEventLevel]);

  // Table 8.1 Calculated points for Sports & Games
  const sportsCalculatedResult = useMemo(() => {
    return calculateTable81Points(sportPosition, sportLevel);
  }, [sportPosition, sportLevel]);

  // Validate and set chosen file
  const handleFileSelect = (file: File | null) => {
    if (!file) {
      setEvidenceFile(null);
      setFileError(null);
      return;
    }

    const fileNameLower = file.name.toLowerCase();
    const hasPdfExtension = fileNameLower.endsWith(".pdf");
    const isPdfMime = file.type === "application/pdf" || file.type === "";
    const isImage = file.type.startsWith("image/") || /\.(png|jpe?g|webp)$/i.test(fileNameLower);

    if (!allowOtherEvidence && !hasPdfExtension && !isPdfMime) {
      setEvidenceFile(null);
      setFileError("Only PDF documents (.pdf) are accepted for this component. Please select a valid PDF file.");
      return;
    }

    if (allowOtherEvidence && !hasPdfExtension && !isPdfMime && !isImage) {
      setEvidenceFile(null);
      setFileError("Accepted file formats are PDF or image files (.pdf, .png, .jpg). Please select a valid document.");
      return;
    }

    if (file.size === 0) {
      setEvidenceFile(null);
      setFileError("The selected evidence file is empty (0 bytes). Please select a valid evidence document.");
      return;
    }

    if (file.size > MAX_FILE_SIZE_BYTES) {
      setEvidenceFile(null);
      setFileError(
        `File size (${(file.size / (1024 * 1024)).toFixed(2)} MB) exceeds the maximum allowed limit of 5 MB.`
      );
      return;
    }

    setEvidenceFile(file);
    setFileError(null);
    setError(null);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);

    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      handleFileSelect(e.dataTransfer.files[0]);
    }
  };

  // Build component-specific submission payload
  const buildPayload = (): AchievementCreate => {
    const semNumber = selectedSemester?.semester_number || 1;
    let payload: AchievementCreate = {
      component_id: componentId,
      semester_id: semesterId,
      title: "",
      component_metadata: {},
    };

    switch (currentSlug) {
      case "academics-gpa": {
        const numGpa = parseFloat(gpa);
        if (isNaN(numGpa) || numGpa < 0.0 || numGpa > 10.0) {
          throw new Error("Please enter a valid GPA between 0.00 and 10.00.");
        }
        payload = {
          component_id: componentId,
          semester_id: semesterId,
          title: `Semester ${semNumber} GPA: ${numGpa.toFixed(2)}`,
          activity_type: "Semester GPA",
          outcome: numGpa.toFixed(2),
          component_metadata: {
            gpa: numGpa,
          },
        };
        break;
      }

      case "clubs-and-cells": {
        const effectiveClub = clubName.trim();
        const clubDisplay = effectiveClub || "Extracurricular / Club Activity";
        const effectiveTitle = clubActivityTitle.trim();
        if ((clubRoleCategory === "Event Coordinator" || clubRoleCategory === "Event Participation" || clubRoleCategory === "Winner" || clubRoleCategory === "Volunteer") && !effectiveTitle) {
          throw new Error(`Activity Title is required for ${clubRoleCategory}. Please enter the title.`);
        }
        const finalTitle = effectiveTitle
          ? (clubRoleCategory === "Event Coordinator" ? `Event Coordinator — ${effectiveTitle}` : (clubRoleCategory === "Volunteer" ? `Volunteer — ${effectiveTitle}` : effectiveTitle))
          : `${clubDisplay} (${clubRoleCategory})`;
        payload = {
          component_id: componentId,
          semester_id: semesterId,
          title: finalTitle,
          activity_type: clubRoleCategory,
          organizer: effectiveClub || undefined,
          event_date: clubDate || undefined,
          outcome: `${clubsCalculatedPoints} Points (${clubRoleCategory})`,
          component_metadata: {
            club_name: effectiveClub,
            role_category: clubRoleCategory,
            event_level: (clubRoleCategory === "Event Participation" || clubRoleCategory === "Winner") ? clubEventLevel : undefined,
            activity_title: effectiveTitle,
            points: clubsCalculatedPoints,
          },
        };
        break;
      }

      case "skillrack": {
        const pts = parseFloat(skillrackPoints);
        if (isNaN(pts) || pts < 0) {
          throw new Error("Please enter valid cumulative Skillrack points (>= 0).");
        }
        const title = skillrackMilestone.trim() || `Skillrack Coding Practice (${pts} pts)`;
        payload = {
          component_id: componentId,
          semester_id: semesterId,
          title,
          activity_type: "Coding Assessment",
          organizer: "Skillrack",
          event_date: skillrackDate || undefined,
          outcome: `${pts} Points`,
          component_metadata: {
            points: pts,
            milestone_title: skillrackMilestone.trim(),
          },
        };
        break;
      }

      case "amcat": {
        const sc = parseFloat(amcatScore);
        if (isNaN(sc) || sc < 0.0 || sc > 10.0) {
          throw new Error("Please enter a valid AMCAT score between 0.0 and 10.0.");
        }
        const title = amcatTitle.trim() || `AMCAT Assessment — Score ${sc.toFixed(1)}/10.0`;
        payload = {
          component_id: componentId,
          semester_id: semesterId,
          title,
          activity_type: "Employability Assessment",
          organizer: "Aspiring Minds / SHL AMCAT",
          event_date: amcatDate || undefined,
          outcome: `Score ${sc.toFixed(1)} / 10.0`,
          component_metadata: {
            score: sc,
            assessment_title: amcatTitle.trim(),
          },
        };
        break;
      }

      case "internship": {
        if (!internCompany.trim()) {
          throw new Error("Please enter the Host Company / Organization name.");
        }
        const title = `Internship at ${internCompany.trim()} (${internClassification})`;
        payload = {
          component_id: componentId,
          semester_id: semesterId,
          title,
          activity_type: internClassification,
          organizer: internCompany.trim(),
          event_date: internDate || undefined,
          outcome: internClassification,
          component_metadata: {
            organizer: internCompany.trim(),
            company_type: internClassification,
            domain: internDomain.trim(),
            duration: internDuration.trim(),
            performance_grade: internPerformanceGrade || undefined,
          },
        };
        break;
      }

      case "sairam-sdg-action-programme": {
        const pts = parseFloat(sapPoints);
        if (isNaN(pts) || pts < 0) {
          throw new Error("Please enter valid SAP points (>= 0).");
        }
        const title = sapTitle.trim() || `Sairam SAP: ${sapCategory}`;
        payload = {
          component_id: componentId,
          semester_id: semesterId,
          title,
          activity_type: sapCategory,
          organizer: "Sairam SDG Action Cell",
          event_date: sapDate || undefined,
          outcome: `${pts} Points`,
          component_metadata: {
            category: sapCategory,
            points: pts,
            activity_title: sapTitle.trim(),
          },
        };
        break;
      }

      case "sairam-innovation-eco-system": {
        if (!innovTitle.trim()) {
          throw new Error("Please enter the Project / Innovation Title.");
        }
        const title = `${innovEventName}: ${innovTitle.trim()}`;
        payload = {
          component_id: componentId,
          semester_id: semesterId,
          title,
          activity_type: innovCategory,
          organizer: "Sairam Innovation Eco-System",
          event_date: innovDate || undefined,
          outcome: innovCategory,
          component_metadata: {
            event_name: innovEventName,
            category: innovCategory,
            project_title: innovTitle.trim(),
          },
        };
        break;
      }

      case "sail": {
        const pts = parseFloat(sailPoints);
        if (isNaN(pts) || pts < 0) {
          throw new Error("Please enter valid cumulative SAIL points (>= 0).");
        }
        const title = sailModule.trim() || `SAIL AI Learning Milestone (${pts} pts)`;
        payload = {
          component_id: componentId,
          semester_id: semesterId,
          title,
          activity_type: "AI Learning Module",
          organizer: "SAIL",
          event_date: sailDate || undefined,
          outcome: `${pts} Points`,
          component_metadata: {
            points: pts,
            module_title: sailModule.trim(),
          },
        };
        break;
      }

      case "sports-and-games": {
        if (!sportName.trim()) {
          throw new Error("Please enter the Sport / Game Name.");
        }
        if (!sportCompetitionName.trim()) {
          throw new Error("Please enter the Competition / Tournament Name.");
        }
        const pts = sportsCalculatedResult.points;
        const pending = sportsCalculatedResult.criteriaPending;
        const title = `${sportName.trim()} — ${sportPosition} (${sportLevel})`;
        payload = {
          component_id: componentId,
          semester_id: semesterId,
          title,
          activity_type: `${sportPosition} (${sportLevel})`,
          organizer: sportCompetitionName.trim(),
          event_date: sportDate || undefined,
          outcome: pending ? "Criteria Pending HOD Confirmation" : `${pts} Points (${sportPosition})`,
          component_metadata: {
            sport_name: sportName.trim(),
            competition_name: sportCompetitionName.trim(),
            competition_level: sportLevel,
            position: sportPosition,
            points: pts,
            calculated_points: pts,
            criteria_pending: pending,
          },
        };
        break;
      }

      case "online-certifications": {
        if (!onlineCourse.trim()) {
          throw new Error("Please enter the certification course title.");
        }
        let effectiveProvider = onlineProvider;
        if (onlineProvider === "Other Approved Platform") {
          const customTrimmed = onlineCustomProvider.trim();
          if (!customTrimmed) {
            throw new Error("Please enter the Platform / Provider Name.");
          }
          if (customTrimmed.length > 120) {
            throw new Error("Platform / Provider Name cannot exceed 120 characters.");
          }
          effectiveProvider = customTrimmed;
        }
        const title = `${onlineCourse.trim()} (${effectiveProvider})`;
        payload = {
          component_id: componentId,
          semester_id: semesterId,
          title,
          activity_type: effectiveProvider,
          organizer: effectiveProvider,
          event_date: onlineDate || undefined,
          outcome: undefined,
          component_metadata: {
            course_name: onlineCourse.trim(),
            provider: onlineProvider,
            custom_provider: onlineProvider === "Other Approved Platform" ? onlineCustomProvider.trim() : undefined,
          },
        };
        break;
      }

      case "nptel-non-credit-transfer": {
        if (!nptelCourse.trim()) {
          throw new Error("Please enter the NPTEL Course Title.");
        }
        const title = `NPTEL: ${nptelCourse.trim()} (${nptelDuration})`;
        const numScore = nptelScore.trim() ? parseFloat(nptelScore) : undefined;
        payload = {
          component_id: componentId,
          semester_id: semesterId,
          title,
          activity_type: "NPTEL Course",
          organizer: "NPTEL / SWAYAM",
          event_date: nptelDate || undefined,
          outcome: nptelCategory,
          component_metadata: {
            course_name: nptelCourse.trim(),
            duration: nptelDuration,
            category: nptelCategory,
            score: numScore,
          },
        };
        break;
      }

      case "gate": {
        if (!gateRegNumber.trim()) {
          throw new Error("Please enter the official GATE registration or roll number.");
        }
        const title = `GATE Examination — ${gateCategory}`;
        const numScore = gateScore.trim() ? parseFloat(gateScore) : undefined;
        payload = {
          component_id: componentId,
          semester_id: semesterId,
          title,
          activity_type: "National Entrance Exam",
          organizer: "IIT GATE Organizing Committee",
          event_date: gateDate || undefined,
          outcome: gateCategory,
          component_metadata: {
            registration_number: gateRegNumber.trim(),
            category: gateCategory,
            score: numScore,
          },
        };
        break;
      }

      case "scouts-for-sdgs": {
        const title = scoutsTitle.trim() || `Scouts for SDGs: ${scoutsCategory}`;
        const numHours = scoutsHours.trim() ? parseFloat(scoutsHours) : undefined;
        payload = {
          component_id: componentId,
          semester_id: semesterId,
          title,
          activity_type: scoutsCategory,
          organizer: "The Bharat Scouts & Guides",
          event_date: scoutsDate || undefined,
          outcome: scoutsCategory,
          component_metadata: {
            category: scoutsCategory,
            hours: numHours,
            activity_title: scoutsTitle.trim(),
          },
        };
        break;
      }

      case "fit-india-certifications": {
        if (!fitIndiaTitle.trim()) {
          throw new Error("Please enter the Fit India Challenge / Activity Name.");
        }
        const pts = parseFloat(fitIndiaScore);
        if (isNaN(pts) || pts < 0) {
          throw new Error("Please enter a valid Fit India score (>= 0).");
        }
        const title = `FIT INDIA: ${fitIndiaTitle.trim()}`;
        payload = {
          component_id: componentId,
          semester_id: semesterId,
          title,
          activity_type: "Fitness Initiative",
          organizer: "Ministry of Youth Affairs and Sports",
          event_date: fitIndiaDate || undefined,
          outcome: `Score ${pts} / 100`,
          component_metadata: {
            activity_title: fitIndiaTitle.trim(),
            score: pts,
          },
        };
        break;
      }

      default: {
        payload = {
          component_id: componentId,
          semester_id: semesterId,
          title: `${currentComponent.name} Submission`,
          component_metadata: {},
        };
        break;
      }
    }

    payload.certificate_status = certificateStatus;
    payload.remarks = remarks.trim() || undefined;
    if (lockedRequest?.id) {
      payload.submission_request_id = lockedRequest.id;
    }

    return payload;
  };

  const handleSubmit = async (submitImmediately: boolean) => {
    if (isDefaultDisabled) {
      setError(
        `Submissions are temporarily paused because the default academic semester (${defaultSemesterName || "Default Semester"}) is currently closed. Please contact the administrator to choose an open default semester.`
      );
      return;
    }
    if (!semesterId) {
      setError("Please select an academic semester.");
      return;
    }
    if (!componentId) {
      setError("Please select a PGPA component.");
      return;
    }
    if (isComponentLocked) {
      const reason = currentComponent?.lock_reason || `This component is currently unavailable for ${selectedSemester?.display_name || "the selected semester"}.`;
      setError(reason);
      return;
    }
    if (currentSlug === "internship") {
      if (submitImmediately && !offerLetterFile) {
        setError("Internship Offer Letter PDF is required before submitting.");
        setOfferLetterError("Offer Letter PDF is required.");
        offerLetterInputRef.current?.focus();
        return;
      }
      if (submitImmediately && !completionCertFile) {
        setError("Internship Completion Certificate PDF is required before submitting.");
        setCompletionCertError("Completion Certificate PDF is required.");
        completionCertInputRef.current?.focus();
        return;
      }
      if (offerLetterError || completionCertError) {
        setError(offerLetterError || completionCertError);
        return;
      }
    } else {
      if (isPdfRequired && certificateStatus === "uploaded" && submitImmediately && !evidenceFile) {
        const evidenceName = currentSlug === "academics-gpa" ? "Semester Marksheet / Grade Sheet PDF" : "Supporting Evidence PDF";
        setError(`${evidenceName} is required by institutional policy for ${currentComponent.name}. Please attach a valid PDF document before submitting.`);
        setFileError(`${evidenceName} is required.`);
        if (fileInputRef.current) {
          fileInputRef.current.focus();
        }
        return;
      }
      if (certificateStatus === "uploaded" && fileError) {
        setError(fileError);
        return;
      }
    }

    try {
      setIsSubmitting(true);
      setError(null);
      const categorizedFiles: { file: File; category: string }[] = [];
      if (currentSlug === "internship") {
        if (offerLetterFile) categorizedFiles.push({ file: offerLetterFile, category: "offer_letter" });
        if (completionCertFile) categorizedFiles.push({ file: completionCertFile, category: "completion_certificate" });
      }
      const willUploadFile =
        currentSlug === "internship"
          ? categorizedFiles.length > 0
          : certificateStatus === "uploaded" && Boolean(evidenceFile);
      setSubmissionStep(
        willUploadFile
          ? submitImmediately
            ? "Uploading evidence to Google Drive and submitting for mentor review..."
            : "Uploading evidence to Google Drive and saving draft..."
          : submitImmediately
            ? "Submitting achievement for mentor review..."
            : "Saving draft achievement..."
      );

      const payload = buildPayload();
      if (currentSlug === "internship") {
        payload.certificate_status = "uploaded";
      }
      await onSubmit(
        payload,
        currentSlug === "internship" ? null : (willUploadFile ? evidenceFile : null),
        submitImmediately,
        currentSlug === "internship" ? categorizedFiles : undefined
      );
      if (onClose) {
        onClose();
      } else {
        resetForm();
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to record achievement and upload evidence.";
      setError(msg);
    } finally {
      setIsSubmitting(false);
      setSubmissionStep("");
    }
  };

  const resetForm = () => {
    setEvidenceFile(null);
    setFileError(null);
    setOfferLetterFile(null);
    setOfferLetterError(null);
    setCompletionCertFile(null);
    setCompletionCertError(null);
    setError(null);
    setRemarks("");
    setCertificateStatus("uploaded");
    setClubName("");
    setClubRoleCategory("Member");
    setSportCompetitionName("");
    setSportName("");
    setSkillrackPoints("");
    setAmcatScore("");
    setGpa("");
  };

  const handleCancel = () => {
    resetForm();
    if (onClose) {
      onClose();
    }
  };

  return (
    <div
      className={
        isModal
          ? "relative w-full max-w-xl max-h-[92vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl bg-white dark:bg-[#181818] p-5 sm:p-7 pb-[calc(5rem+env(safe-area-inset-bottom,0px))] sm:pb-7 text-left shadow-xl transition-all border border-slate-200 dark:border-[#2e2e2e] custom-scrollbar"
          : "w-full max-w-3xl mx-auto rounded-2xl bg-white dark:bg-[#181818] p-4 sm:p-7 text-left shadow-2xs transition-all border border-slate-200 dark:border-[#2e2e2e]"
      }
    >
      {/* Header */}
      <div className="flex items-start sm:items-center justify-between gap-3 pb-3.5 border-b border-slate-200 dark:border-[#292929]">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h2 id="submit-achievement-modal-title" className="pgpa-h2 text-slate-900 dark:text-[#F8F8F8]">
              {currentSlug === "academics-gpa" ? "Record Semester GPA" : "Submit Achievement"}
            </h2>
            <span className="rounded-full bg-emerald-50 dark:bg-[#5DD62C]/15 px-2.5 py-0.5 text-xs font-semibold text-[#2a6113] dark:text-[#5DD62C] border border-emerald-200/80 dark:border-[#5DD62C]/35">
              {currentComponent?.credit_value ?? 3} Credits
            </span>
          </div>
          <p className="text-[13px] text-slate-500 dark:text-[#A3A3A3] mt-0.5 truncate">
            {currentSlug === "academics-gpa"
              ? "Semester GPA and marksheet upload"
              : `${currentComponent?.name || "Selected activity"} submission`}
          </p>
        </div>

        {isModal && onClose && (
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="rounded-lg p-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#181818] transition-colors cursor-pointer min-h-[36px] min-w-[36px] flex items-center justify-center"
            aria-label="Close modal"
          >
            <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        )}
      </div>

      {/* Form Body */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleSubmit(true);
        }}
        className="mt-4 space-y-4 text-xs"
      >
        {error && (
          <div className="rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/80 dark:bg-rose-950/40 p-3 text-xs text-rose-700 dark:text-rose-300 flex items-start gap-2">
            <svg className="h-4 w-4 shrink-0 text-rose-500 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
            </svg>
            <div className="flex-1 font-medium leading-relaxed">{error}</div>
          </div>
        )}

        {/* Notice when Default Semester is Closed */}
        {isDefaultDisabled && (
          <div className="rounded-xl border border-amber-300 dark:border-amber-700/60 bg-amber-50 dark:bg-amber-950/40 p-3.5 text-xs text-amber-900 dark:text-amber-200 space-y-1 shadow-2xs">
            <div className="flex items-center gap-2 font-bold text-amber-800 dark:text-amber-300">
              <svg className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
              </svg>
              <span>Submissions Temporarily Paused</span>
            </div>
            <p className="leading-relaxed">
              The administrator-configured default semester (<strong>{defaultSemesterName}</strong>) is currently closed. Student achievement submissions are paused until the administrator enables this semester or designates an open default semester in the Administrator Console.
            </p>
          </div>
        )}

        {/* ==================================================================== */}
        {/* Section 1 — Basic Details                                           */}
        {/* ==================================================================== */}
        <div className="space-y-3.5 pt-1">
          <div className="flex items-center gap-2.5 pb-2 border-b border-slate-100 dark:border-[#292929]">
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-emerald-100 dark:bg-[#5DD62C]/20 text-[#2a6113] dark:text-[#5DD62C] text-xs font-bold shrink-0">
              1
            </span>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-[#F8F8F8]">
              Basic Details
            </h3>
          </div>

          {/* Locked Submission Request Banner (When entering from Submit Now) */}
          {lockedRequest && (
            <div className="rounded-xl border border-[#FFB347]/70 dark:border-[#5DD62C]/40 bg-[#FFB347]/10 dark:bg-[#5DD62C]/10 p-3.5 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-7 h-7 rounded-lg bg-[#FFB347]/30 dark:bg-[#5DD62C]/20 text-[#1E2A33] dark:text-[#5DD62C] flex items-center justify-center shrink-0">
                    <ComponentIcon slug={lockedRequest.component_slug} className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs sm:text-[13px] font-bold text-slate-900 dark:text-[#F8F8F8] truncate">
                      {lockedRequest.title}
                    </p>
                    <p className="text-xs text-slate-600 dark:text-[#B0B0B0]">
                      {lockedRequest.component_name} &bull; {lockedRequest.semester_display_name}
                    </p>
                  </div>
                </div>
                {lockedRequest.is_submitted ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-[#5DD62C]">
                    <CheckCircle2 className="w-3 h-3" />
                    Already Submitted
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-white/80 dark:bg-[#202020] text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-[#333]">
                    <Lock className="w-3 h-3" />
                    Locked by Request
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                {lockedRequest.message}
              </p>
              <p className="inline-flex items-center gap-1 text-xs text-slate-600 dark:text-[#A3A3A3]">
                <Calendar className="w-3.5 h-3.5" />
                <span>Deadline: <strong>{lockedRequest.deadline_ist}</strong></span>
              </p>
            </div>
          )}

          {/* Top Selectors: Semester and Component */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {/* Semester Selector */}
            <div>
              <label className="block text-[13px] font-medium text-slate-700 dark:text-[#CFCFCF] mb-1.5">
                Academic Semester *
              </label>
              <select
                value={semesterId}
                onChange={(e) => setSemesterId(e.target.value)}
                disabled={isRequestLocked || isSubmitting || semesterLoading || isDefaultDisabled || semesters.length === 0}
                required
                className="w-full rounded-xl border border-slate-300 dark:border-[#2e2e2e] bg-white dark:bg-[#202020] px-3 py-2 text-sm font-medium text-slate-900 dark:text-[#F8F8F8] focus:border-[#337418] dark:focus:border-[#5DD62C] focus:ring-1 focus:ring-[#337418] dark:focus:ring-[#5DD62C] focus:outline-none h-10 disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {semesterLoading ? (
                  <option value="">Loading active semesters...</option>
                ) : isDefaultDisabled ? (
                  <option value="">Default semester closed</option>
                ) : semesters.length === 0 ? (
                  <option value="">No semesters currently open</option>
                ) : (
                  semesters.map((s) => (
                    <option key={s.id} value={s.id}>
                      {formatSemester(s.id, s.display_name)}
                    </option>
                  ))
                )}
              </select>
              {isDefaultDisabled ? (
                <p className="mt-1.5 text-xs text-amber-600 dark:text-amber-400 font-medium leading-snug">
                  Default semester ({defaultSemesterName}) is closed.
                </p>
              ) : semesters.length === 0 && !semesterLoading && (
                <p className="mt-1.5 text-xs text-amber-600 dark:text-amber-400 font-medium leading-snug">
                  No open semesters for submissions.
                </p>
              )}
            </div>

            {/* Component Selector */}
            <div>
              <label className="block text-[13px] font-medium text-slate-700 dark:text-[#CFCFCF] mb-1.5">
                PGPA Component *
              </label>
              <select
                value={componentId}
                onChange={(e) => setComponentId(e.target.value)}
                disabled={isRequestLocked || isSubmitting}
                required
                className="w-full rounded-xl border border-slate-300 dark:border-[#2e2e2e] bg-white dark:bg-[#202020] px-3 py-2 text-sm font-medium text-slate-900 dark:text-[#F8F8F8] focus:border-[#337418] dark:focus:border-[#5DD62C] focus:ring-1 focus:ring-[#337418] dark:focus:ring-[#5DD62C] focus:outline-none h-10 disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {activeComponents.map((c) => {
                  const isLocked = c.is_enabled_for_semester === false || c.submission_mode === "hod_excel_import";
                  return (
                    <option key={c.id} value={c.id}>
                      #{String(c.display_order).padStart(2, "0")} — {c.name} {isLocked ? `[Locked]` : `(${c.credit_value ?? 3} Cr)`}
                    </option>
                  );
                })}
              </select>
            </div>
          </div>
        </div>

        {/* Lock Warning Banner if selected component is unavailable */}
        {isComponentLocked && (
          <div className="rounded-xl border border-amber-300 dark:border-amber-700/60 bg-amber-50 dark:bg-amber-950/40 p-3.5 text-xs text-amber-800 dark:text-amber-200 flex items-start gap-2.5">
            <svg className="h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2}>
              <rect width="18" height="11" x="3" y="11" rx="2" ry="2" />
              <path d="M7 11V7a5 5 0 0 1 10 0v4" />
            </svg>
            <div>
              <div className="font-bold text-amber-900 dark:text-amber-100 flex items-center gap-1.5">
                <span>Component Locked</span>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-200 dark:bg-amber-900/60 font-semibold">
                  {selectedSemester?.display_name || "Selected Semester"}
                </span>
              </div>
              <p className="mt-1 leading-relaxed">
                {currentComponent?.lock_reason || `This component is currently unavailable for ${selectedSemester?.display_name || "the selected semester"}.`}
              </p>
            </div>
          </div>
        )}

        {/* ==================================================================== */}
        {/* Section 2 — Activity Details (Relevant Fields Only)                 */}
        {/* ==================================================================== */}
        <div className="space-y-3 pt-2">
          <div className="flex items-center gap-2.5 pb-2 border-b border-slate-100 dark:border-[#292929]">
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-emerald-100 dark:bg-[#5DD62C]/20 text-[#2a6113] dark:text-[#5DD62C] text-xs font-bold shrink-0">
              2
            </span>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-[#F8F8F8]">
              Activity Details
            </h3>
          </div>

          {/* 1. ACADEMICS (GPA ONLY) */}
          {currentSlug === "academics-gpa" && (
            <div className="rounded-xl border border-indigo-200 dark:border-indigo-900/60 bg-indigo-50/40 dark:bg-indigo-950/20 p-4 space-y-3.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-indigo-900 dark:text-indigo-300 uppercase tracking-wider">
                  University Semester GPA Evaluation
                </span>
                <span className="text-[10px] font-semibold text-indigo-700 dark:text-indigo-400">
                  Table B Scale &bull; 40% PGPA Weight
                </span>
              </div>

              <div>
                <label className="block text-[13px] font-medium text-slate-700 dark:text-[#CFCFCF] mb-1.5">
                  Semester Grade Point Average (GPA) *
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0.00"
                  max="10.00"
                  required
                  disabled={isSubmitting}
                  placeholder="e.g. 8.75"
                  value={gpa}
                  onChange={(e) => setGpa(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-[#292929] bg-white dark:bg-[#181818] px-3 py-2 text-sm font-semibold text-slate-900 dark:text-[#F5F5F5] focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 min-h-[40px]"
                />
                <span className="text-[11px] text-slate-500 dark:text-[#A3A3A3] mt-1 block">
                  Official university GPA on a 10.0 scale as published on your Anna University marksheet.
                </span>
              </div>

              {/* Live Table B Preview */}
              {gpa && !isNaN(parseFloat(gpa)) && parseFloat(gpa) >= 0 && parseFloat(gpa) <= 10 && (
                <div className="p-3 rounded-lg bg-white dark:bg-[#181818] border border-indigo-200/80 dark:border-indigo-900/40 flex items-center justify-between">
                  <div>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 block">Table B Evaluation Grade:</span>
                    <span className="text-sm font-bold text-indigo-700 dark:text-indigo-300">
                      Grade {scoreToGradeTableB(parseFloat(gpa)).grade} ({scoreToGradeTableB(parseFloat(gpa)).points} Grade Points)
                    </span>
                  </div>
                  <span className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                    Valid Scale (0.00 – 10.00)
                  </span>
                </div>
              )}
            </div>
          )}

          {/* 3. SKILLRACK */}
          {currentSlug === "skillrack" && (
            <div className="rounded-xl border border-slate-200 dark:border-[#292929] bg-slate-50/50 dark:bg-[#181818]/40 p-4 space-y-3.5">
              <div className="flex items-center justify-between">
                <span className="text-[13px] font-semibold text-slate-800 dark:text-[#F5F5F5]">
                  Skillrack Coding Assessment (Table 1.1)
                </span>
                <span className="text-[10px] font-semibold text-blue-600 dark:text-[#5DD62C]">
                  3 Credits &bull; Semester Thresholds
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[13px] font-medium text-slate-700 dark:text-[#CFCFCF] mb-1.5">
                    Cumulative Skillrack Points *
                  </label>
                  <input
                    type="number"
                    min="0"
                    required
                    placeholder="e.g. 2450"
                    value={skillrackPoints}
                    onChange={(e) => setSkillrackPoints(e.target.value)}
                    disabled={isSubmitting}
                    className="w-full rounded-xl border border-slate-300 dark:border-[#2e2e2e] bg-white dark:bg-[#202020] px-3 py-2 text-sm font-medium text-slate-900 dark:text-[#F5F5F5] h-10 focus:border-[#337418] dark:focus:border-[#5DD62C] focus:ring-1 focus:ring-[#337418] dark:focus:ring-[#5DD62C] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[13px] font-medium text-slate-700 dark:text-[#CFCFCF] mb-1.5">
                    Milestone / Assessment Date *
                  </label>
                  <input
                    type="date"
                    value={skillrackDate}
                    onChange={(e) => setSkillrackDate(e.target.value)}
                    disabled={isSubmitting}
                    className="w-full rounded-xl border border-slate-300 dark:border-[#2e2e2e] bg-white dark:bg-[#202020] px-3 py-2 text-sm font-medium text-slate-900 dark:text-[#F5F5F5] h-10 focus:border-[#337418] dark:focus:border-[#5DD62C] focus:ring-1 focus:ring-[#337418] dark:focus:ring-[#5DD62C] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[13px] font-medium text-slate-700 dark:text-[#CFCFCF] mb-1.5">
                  Assessment / Track Title (Optional)
                </label>
                <input
                  type="text"
                  placeholder="e.g. Daily Challenge 100-Day Streak & Advanced Track Tests"
                  value={skillrackMilestone}
                  onChange={(e) => setSkillrackMilestone(e.target.value)}
                  disabled={isSubmitting}
                  className="w-full rounded-xl border border-slate-300 dark:border-[#2e2e2e] bg-white dark:bg-[#202020] px-3 py-2 text-sm font-medium text-slate-900 dark:text-[#F5F5F5] h-10 focus:border-[#337418] dark:focus:border-[#5DD62C] focus:ring-1 focus:ring-[#337418] dark:focus:ring-[#5DD62C] focus:outline-none"
                />
              </div>
            </div>
          )}

          {/* 4. AMCAT */}
          {currentSlug === "amcat" && (
            <div className="rounded-xl border border-slate-200 dark:border-[#292929] bg-slate-50/50 dark:bg-[#181818]/40 p-4 space-y-3.5">
              <div className="flex items-center justify-between">
                <span className="text-[13px] font-semibold text-slate-800 dark:text-[#F5F5F5]">
                  AMCAT Employability Assessment (Table 2.1)
                </span>
                <span className="text-[10px] font-semibold text-blue-600 dark:text-[#5DD62C]">
                  3 Credits &bull; 0.0 – 10.0 Scale
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[13px] font-medium text-slate-700 dark:text-[#CFCFCF] mb-1.5">
                    AMCAT Overall Score (0.0 – 10.0) *
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    min="0.0"
                    max="10.0"
                    required
                    placeholder="e.g. 8.5"
                    value={amcatScore}
                    onChange={(e) => setAmcatScore(e.target.value)}
                    disabled={isSubmitting}
                    className="w-full rounded-xl border border-slate-300 dark:border-[#2e2e2e] bg-white dark:bg-[#202020] px-3 py-2 text-sm font-medium text-slate-900 dark:text-[#F5F5F5] h-10 focus:border-[#337418] dark:focus:border-[#5DD62C] focus:ring-1 focus:ring-[#337418] dark:focus:ring-[#5DD62C] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[13px] font-medium text-slate-700 dark:text-[#CFCFCF] mb-1.5">
                    Assessment Date *
                  </label>
                  <input
                    type="date"
                    value={amcatDate}
                    onChange={(e) => setAmcatDate(e.target.value)}
                    disabled={isSubmitting}
                    className="w-full rounded-xl border border-slate-300 dark:border-[#2e2e2e] bg-white dark:bg-[#202020] px-3 py-2 text-sm font-medium text-slate-900 dark:text-[#F5F5F5] h-10 focus:border-[#337418] dark:focus:border-[#5DD62C] focus:ring-1 focus:ring-[#337418] dark:focus:ring-[#5DD62C] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[13px] font-medium text-slate-700 dark:text-[#CFCFCF] mb-1.5">
                  Assessment Batch / Cycle Title
                </label>
                <input
                  type="text"
                  placeholder="e.g. AMCAT Employability Assessment Cycle 1"
                  value={amcatTitle}
                  onChange={(e) => setAmcatTitle(e.target.value)}
                  disabled={isSubmitting}
                  className="w-full rounded-xl border border-slate-300 dark:border-[#2e2e2e] bg-white dark:bg-[#202020] px-3 py-2 text-sm font-medium text-slate-900 dark:text-[#F5F5F5] h-10 focus:border-[#337418] dark:focus:border-[#5DD62C] focus:ring-1 focus:ring-[#337418] dark:focus:ring-[#5DD62C] focus:outline-none"
                />
              </div>
            </div>
          )}

          {/* 5. INTERNSHIP */}
          {currentSlug === "internship" && (
            <div className="rounded-xl border border-slate-200 dark:border-[#292929] bg-slate-50/50 dark:bg-[#181818]/40 p-4 space-y-3.5">
              <div className="flex items-center justify-between">
                <span className="text-[13px] font-semibold text-slate-800 dark:text-[#F5F5F5]">
                  Industrial Internship Evaluation (Table 3.3)
                </span>
                <span className="text-[10px] font-semibold text-blue-600 dark:text-[#5DD62C]">
                  3 Credits &bull; Core / Others
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[13px] font-medium text-slate-700 dark:text-[#CFCFCF] mb-1.5">
                    Host Company / Organization *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Zoho Corporation, L&T, BSNL"
                    value={internCompany}
                    onChange={(e) => setInternCompany(e.target.value)}
                    disabled={isSubmitting}
                    className="w-full rounded-xl border border-slate-300 dark:border-[#2e2e2e] bg-white dark:bg-[#202020] px-3 py-2 text-sm font-medium text-slate-900 dark:text-[#F5F5F5] h-10 focus:border-[#337418] dark:focus:border-[#5DD62C] focus:ring-1 focus:ring-[#337418] dark:focus:ring-[#5DD62C] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[13px] font-medium text-slate-700 dark:text-[#CFCFCF] mb-1.5">
                    Company Classification *
                  </label>
                  <select
                    value={internClassification}
                    onChange={(e) => setInternClassification(e.target.value)}
                    disabled={isSubmitting}
                    className="w-full rounded-xl border border-slate-300 dark:border-[#2e2e2e] bg-white dark:bg-[#202020] px-3 py-2 text-sm font-medium text-slate-900 dark:text-[#F5F5F5] h-10 focus:border-[#337418] dark:focus:border-[#5DD62C] focus:ring-1 focus:ring-[#337418] dark:focus:ring-[#5DD62C] focus:outline-none"
                  >
                    <option value="Core / with stipend">Core / with stipend (Min A+ Grade)</option>
                    <option value="Others">Others (Upto A Grade)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[13px] font-medium text-slate-700 dark:text-[#CFCFCF] mb-1.5">
                    Domain / Role
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Full-Stack Developer"
                    value={internDomain}
                    onChange={(e) => setInternDomain(e.target.value)}
                    disabled={isSubmitting}
                    className="w-full rounded-xl border border-slate-300 dark:border-[#2e2e2e] bg-white dark:bg-[#202020] px-3 py-2 text-sm font-medium text-slate-900 dark:text-[#F5F5F5] h-10 focus:border-[#337418] dark:focus:border-[#5DD62C] focus:ring-1 focus:ring-[#337418] dark:focus:ring-[#5DD62C] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[13px] font-medium text-slate-700 dark:text-[#CFCFCF] mb-1.5">
                    Duration
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. 8 Weeks"
                    value={internDuration}
                    onChange={(e) => setInternDuration(e.target.value)}
                    disabled={isSubmitting}
                    className="w-full rounded-xl border border-slate-300 dark:border-[#2e2e2e] bg-white dark:bg-[#202020] px-3 py-2 text-sm font-medium text-slate-900 dark:text-[#F5F5F5] h-10 focus:border-[#337418] dark:focus:border-[#5DD62C] focus:ring-1 focus:ring-[#337418] dark:focus:ring-[#5DD62C] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[13px] font-medium text-slate-700 dark:text-[#CFCFCF] mb-1.5">
                    Completion Date *
                  </label>
                  <input
                    type="date"
                    value={internDate}
                    onChange={(e) => setInternDate(e.target.value)}
                    disabled={isSubmitting}
                    className="w-full rounded-xl border border-slate-300 dark:border-[#2e2e2e] bg-white dark:bg-[#202020] px-3 py-2 text-sm font-medium text-slate-900 dark:text-[#F5F5F5] h-10 focus:border-[#337418] dark:focus:border-[#5DD62C] focus:ring-1 focus:ring-[#337418] dark:focus:ring-[#5DD62C] focus:outline-none"
                  />
                </div>
              </div>
            </div>
          )}

          {/* 6. SAIRAM SDG ACTION PROGRAMME */}
          {currentSlug === "sairam-sdg-action-programme" && (
            <div className="rounded-xl border border-slate-200 dark:border-[#292929] bg-slate-50/50 dark:bg-[#181818]/40 p-4 space-y-3.5">
              <div className="flex items-center justify-between">
                <span className="text-[13px] font-semibold text-slate-800 dark:text-[#F5F5F5]">
                  Sairam SDG Action Programme (Table 4.1 &amp; 4.2)
                </span>
                <span className="text-[10px] font-semibold text-blue-600 dark:text-[#5DD62C]">
                  3 Credits &bull; Service &amp; Drill
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[13px] font-medium text-slate-700 dark:text-[#CFCFCF] mb-1.5">
                    SAP Activity Category *
                  </label>
                  <select
                    value={sapCategory}
                    onChange={(e) => setSapCategory(e.target.value)}
                    disabled={isSubmitting}
                    className="w-full rounded-xl border border-slate-300 dark:border-[#2e2e2e] bg-white dark:bg-[#202020] px-3 py-2 text-sm font-medium text-slate-900 dark:text-[#F5F5F5] h-10 focus:border-[#337418] dark:focus:border-[#5DD62C] focus:ring-1 focus:ring-[#337418] dark:focus:ring-[#5DD62C] focus:outline-none"
                  >
                    <option value="Member (10 pts)">Member (10 pts)</option>
                    <option value="1 Activity (15 pts)">1 Activity (15 pts)</option>
                    <option value="2 Activities (30 pts)">2 Activities (30 pts)</option>
                    <option value="16h Drill (40 pts)">16h Drill (40 pts)</option>
                    <option value="25h Drill (75 pts)">25h Drill (75 pts)</option>
                    <option value="Best Unit / RD Parade (75 pts)">Best Unit / RD Parade (75 pts)</option>
                    <option value="Other Approved SAP Action">Other Approved SAP Action</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[13px] font-medium text-slate-700 dark:text-[#CFCFCF] mb-1.5">
                    SAP Points Awarded *
                  </label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={sapPoints}
                    onChange={(e) => setSapPoints(e.target.value)}
                    disabled={isSubmitting}
                    className="w-full rounded-xl border border-slate-300 dark:border-[#2e2e2e] bg-white dark:bg-[#202020] px-3 py-2 text-sm font-medium text-slate-900 dark:text-[#F5F5F5] h-10 focus:border-[#337418] dark:focus:border-[#5DD62C] focus:ring-1 focus:ring-[#337418] dark:focus:ring-[#5DD62C] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[13px] font-medium text-slate-700 dark:text-[#CFCFCF] mb-1.5">
                    Initiative / Project Details
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. SDG 6 Clean Water Community Outreach"
                    value={sapTitle}
                    onChange={(e) => setSapTitle(e.target.value)}
                    disabled={isSubmitting}
                    className="w-full rounded-xl border border-slate-300 dark:border-[#2e2e2e] bg-white dark:bg-[#202020] px-3 py-2 text-sm font-medium text-slate-900 dark:text-[#F5F5F5] h-10 focus:border-[#337418] dark:focus:border-[#5DD62C] focus:ring-1 focus:ring-[#337418] dark:focus:ring-[#5DD62C] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[13px] font-medium text-slate-700 dark:text-[#CFCFCF] mb-1.5">
                    Date of Activity *
                  </label>
                  <input
                    type="date"
                    value={sapDate}
                    onChange={(e) => setSapDate(e.target.value)}
                    disabled={isSubmitting}
                    className="w-full rounded-xl border border-slate-300 dark:border-[#2e2e2e] bg-white dark:bg-[#202020] px-3 py-2 text-sm font-medium text-slate-900 dark:text-[#F5F5F5] h-10 focus:border-[#337418] dark:focus:border-[#5DD62C] focus:ring-1 focus:ring-[#337418] dark:focus:ring-[#5DD62C] focus:outline-none"
                  />
                </div>
              </div>
            </div>
          )}

          {/* 7. SAIRAM INNOVATION ECO-SYSTEM */}
          {currentSlug === "sairam-innovation-eco-system" && (
            <div className="rounded-xl border border-slate-200 dark:border-[#292929] bg-slate-50/50 dark:bg-[#181818]/40 p-4 space-y-3.5">
              <div className="flex items-center justify-between">
                <span className="text-[13px] font-semibold text-slate-800 dark:text-[#F5F5F5]">
                  Innovation Eco-System (Table 5.1)
                </span>
                <span className="text-[10px] font-semibold text-blue-600 dark:text-[#5DD62C]">
                  4 Credits &bull; Stage Outcomes
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[13px] font-medium text-slate-700 dark:text-[#CFCFCF] mb-1.5">
                    Innovation Event *
                  </label>
                  <select
                    value={innovEventName}
                    onChange={(e) => setInnovEventName(e.target.value)}
                    disabled={isSubmitting}
                    className="w-full rounded-xl border border-slate-300 dark:border-[#2e2e2e] bg-white dark:bg-[#202020] px-3 py-2 text-sm font-medium text-slate-900 dark:text-[#F5F5F5] h-10 focus:border-[#337418] dark:focus:border-[#5DD62C] focus:ring-1 focus:ring-[#337418] dark:focus:ring-[#5DD62C] focus:outline-none"
                  >
                    <option value="Ideathon">Ideathon</option>
                    <option value="Solvethon">Solvethon</option>
                    <option value="Innovathon">Innovathon</option>
                    <option value="Inspirathon">Inspirathon</option>
                    <option value="Other Innovation Challenge">Other Innovation Challenge</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[13px] font-medium text-slate-700 dark:text-[#CFCFCF] mb-1.5">
                    Achievement Outcome (Table 5.1) *
                  </label>
                  <select
                    value={innovCategory}
                    onChange={(e) => setInnovCategory(e.target.value)}
                    disabled={isSubmitting}
                    className="w-full rounded-xl border border-slate-300 dark:border-[#2e2e2e] bg-white dark:bg-[#202020] px-3 py-2 text-sm font-medium text-slate-900 dark:text-[#F5F5F5] h-10 focus:border-[#337418] dark:focus:border-[#5DD62C] focus:ring-1 focus:ring-[#337418] dark:focus:ring-[#5DD62C] focus:outline-none"
                  >
                    <option value="Overall Winners 3 Teams">Overall Winners 3 Teams (Grade O, 10 GP)</option>
                    <option value="SDG wise winners 51 teams">SDG wise winners 51 teams (Grade A+, 9 GP)</option>
                    <option value="12 Teams eliminated out of top 15">Round 2 Finalist / Top 15 (Grade A, 7 GP)</option>
                    <option value="10 Teams eliminated out of top 25">Round 1 Finalist / Top 25 (Grade B+, 5 GP)</option>
                    <option value="Participants who will submit the proposal in time">Proposal Submitted In Time (Grade B, 3 GP)</option>
                    <option value="Participants who will submit the proposal after the due date">Proposal Submitted After Due Date (Grade C, 1 GP)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[13px] font-medium text-slate-700 dark:text-[#CFCFCF] mb-1.5">
                    Project / Innovation Title *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. IoT AI Precision Irrigation Controller"
                    value={innovTitle}
                    onChange={(e) => setInnovTitle(e.target.value)}
                    disabled={isSubmitting}
                    className="w-full rounded-xl border border-slate-300 dark:border-[#2e2e2e] bg-white dark:bg-[#202020] px-3 py-2 text-sm font-medium text-slate-900 dark:text-[#F5F5F5] h-10 focus:border-[#337418] dark:focus:border-[#5DD62C] focus:ring-1 focus:ring-[#337418] dark:focus:ring-[#5DD62C] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[13px] font-medium text-slate-700 dark:text-[#CFCFCF] mb-1.5">
                    Event / Presentation Date *
                  </label>
                  <input
                    type="date"
                    value={innovDate}
                    onChange={(e) => setInnovDate(e.target.value)}
                    disabled={isSubmitting}
                    className="w-full rounded-xl border border-slate-300 dark:border-[#2e2e2e] bg-white dark:bg-[#202020] px-3 py-2 text-sm font-medium text-slate-900 dark:text-[#F5F5F5] h-10 focus:border-[#337418] dark:focus:border-[#5DD62C] focus:ring-1 focus:ring-[#337418] dark:focus:ring-[#5DD62C] focus:outline-none"
                  />
                </div>
              </div>
            </div>
          )}

          {/* 8. SAIL */}
          {currentSlug === "sail" && (
            <div className="rounded-xl border border-slate-200 dark:border-[#292929] bg-slate-50/50 dark:bg-[#181818]/40 p-4 space-y-3.5">
              <div className="flex items-center justify-between">
                <span className="text-[13px] font-semibold text-slate-800 dark:text-[#F5F5F5]">
                  Sairam AI Learning — SAIL (Table 6.2)
                </span>
                <span className="text-[10px] font-semibold text-blue-600 dark:text-[#5DD62C]">
                  3 Credits &bull; Semester Milestones
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[13px] font-medium text-slate-700 dark:text-[#CFCFCF] mb-1.5">
                    Cumulative SAIL Points *
                  </label>
                  <input
                    type="number"
                    min="0"
                    required
                    placeholder="e.g. 210"
                    value={sailPoints}
                    onChange={(e) => setSailPoints(e.target.value)}
                    disabled={isSubmitting}
                    className="w-full rounded-xl border border-slate-300 dark:border-[#2e2e2e] bg-white dark:bg-[#202020] px-3 py-2 text-sm font-medium text-slate-900 dark:text-[#F5F5F5] h-10 focus:border-[#337418] dark:focus:border-[#5DD62C] focus:ring-1 focus:ring-[#337418] dark:focus:ring-[#5DD62C] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[13px] font-medium text-slate-700 dark:text-[#CFCFCF] mb-1.5">
                    Completion Date *
                  </label>
                  <input
                    type="date"
                    value={sailDate}
                    onChange={(e) => setSailDate(e.target.value)}
                    disabled={isSubmitting}
                    className="w-full rounded-xl border border-slate-300 dark:border-[#2e2e2e] bg-white dark:bg-[#202020] px-3 py-2 text-sm font-medium text-slate-900 dark:text-[#F5F5F5] h-10 focus:border-[#337418] dark:focus:border-[#5DD62C] focus:ring-1 focus:ring-[#337418] dark:focus:ring-[#5DD62C] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[13px] font-medium text-slate-700 dark:text-[#CFCFCF] mb-1.5">
                  AI Track / Module Name
                </label>
                <input
                  type="text"
                  placeholder="e.g. Deep Learning & Computer Vision Specialization Track"
                  value={sailModule}
                  onChange={(e) => setSailModule(e.target.value)}
                  disabled={isSubmitting}
                  className="w-full rounded-xl border border-slate-300 dark:border-[#2e2e2e] bg-white dark:bg-[#202020] px-3 py-2 text-sm font-medium text-slate-900 dark:text-[#F5F5F5] h-10 focus:border-[#337418] dark:focus:border-[#5DD62C] focus:ring-1 focus:ring-[#337418] dark:focus:ring-[#5DD62C] focus:outline-none"
                />
              </div>
            </div>
          )}

          {/* 9. SPORTS & GAMES */}
          {currentSlug === "sports-and-games" && (
            <div className="rounded-xl border border-slate-200 dark:border-[#292929] bg-slate-50/50 dark:bg-[#181818]/40 p-4 space-y-3.5">
              <div className="flex items-center justify-between">
                <span className="text-[13px] font-semibold text-slate-800 dark:text-[#F5F5F5]">
                  Sports &amp; Games Competition (Table 8.1 &amp; 8.2)
                </span>
                <span className="text-[10px] font-semibold text-blue-600 dark:text-[#5DD62C]">
                  3 Credits &bull; Table 8.1 Medal Matrix
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[13px] font-medium text-slate-700 dark:text-[#CFCFCF] mb-1.5">
                    Sport / Game Name *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Cricket, Badminton, Athletics, Volleyball"
                    value={sportName}
                    onChange={(e) => setSportName(e.target.value)}
                    disabled={isSubmitting}
                    className="w-full rounded-xl border border-slate-300 dark:border-[#2e2e2e] bg-white dark:bg-[#202020] px-3 py-2 text-sm font-medium text-slate-900 dark:text-[#F5F5F5] h-10 focus:border-[#337418] dark:focus:border-[#5DD62C] focus:ring-1 focus:ring-[#337418] dark:focus:ring-[#5DD62C] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[13px] font-medium text-slate-700 dark:text-[#CFCFCF] mb-1.5">
                    Competition / Tournament Name *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Anna University Zonal Championship 2024"
                    value={sportCompetitionName}
                    onChange={(e) => setSportCompetitionName(e.target.value)}
                    disabled={isSubmitting}
                    className="w-full rounded-xl border border-slate-300 dark:border-[#2e2e2e] bg-white dark:bg-[#202020] px-3 py-2 text-sm font-medium text-slate-900 dark:text-[#F5F5F5] h-10 focus:border-[#337418] dark:focus:border-[#5DD62C] focus:ring-1 focus:ring-[#337418] dark:focus:ring-[#5DD62C] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[13px] font-medium text-slate-700 dark:text-[#CFCFCF] mb-1.5">
                    Competition Level (Table 8.1) *
                  </label>
                  <select
                    value={sportLevel}
                    onChange={(e) => setSportLevel(e.target.value)}
                    disabled={isSubmitting}
                    className="w-full rounded-xl border border-slate-300 dark:border-[#2e2e2e] bg-white dark:bg-[#202020] px-3 py-2 text-sm font-medium text-slate-900 dark:text-[#F5F5F5] h-10 focus:border-[#337418] dark:focus:border-[#5DD62C] focus:ring-1 focus:ring-[#337418] dark:focus:ring-[#5DD62C] focus:outline-none"
                  >
                    <option value="Sports Day (Intra-College)">Sports Day (Intra-College)</option>
                    <option value="AU Zonal / District Level">AU Zonal / District Level</option>
                    <option value="AU International / State Level">AU International / State Level</option>
                    <option value="National / South University Level">National / South University Level</option>
                    <option value="All India Level (Pending HOD Confirmation)">All India Level (Pending HOD Confirmation)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[13px] font-medium text-slate-700 dark:text-[#CFCFCF] mb-1.5">
                    Position / Achievement (Table 8.1) *
                  </label>
                  <select
                    value={sportPosition}
                    onChange={(e) => setSportPosition(e.target.value)}
                    disabled={isSubmitting}
                    className="w-full rounded-xl border border-slate-300 dark:border-[#2e2e2e] bg-white dark:bg-[#202020] px-3 py-2 text-sm font-medium text-slate-900 dark:text-[#F5F5F5] h-10 focus:border-[#337418] dark:focus:border-[#5DD62C] focus:ring-1 focus:ring-[#337418] dark:focus:ring-[#5DD62C] focus:outline-none"
                  >
                    <option value="Gold / 1st Place">Gold / 1st Place</option>
                    <option value="Silver / 2nd Place">Silver / 2nd Place</option>
                    <option value="Bronze / 3rd Place">Bronze / 3rd Place</option>
                    <option value="Participation">Participation</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[13px] font-medium text-slate-700 dark:text-[#CFCFCF] mb-1.5">
                  Event Date *
                </label>
                <input
                  type="date"
                  value={sportDate}
                  onChange={(e) => setSportDate(e.target.value)}
                  disabled={isSubmitting}
                  className="w-full rounded-xl border border-slate-300 dark:border-[#2e2e2e] bg-white dark:bg-[#202020] px-3 py-2 text-sm font-medium text-slate-900 dark:text-[#F5F5F5] h-10 focus:border-[#337418] dark:focus:border-[#5DD62C] focus:ring-1 focus:ring-[#337418] dark:focus:ring-[#5DD62C] focus:outline-none"
                />
              </div>

              {/* Live Table 8.1 Calculated Points Preview */}
              <div className="p-3.5 rounded-xl bg-white dark:bg-[#181818] border border-blue-200/80 dark:border-[#292929] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 shadow-2xs">
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-[#A3A3A3] block">
                    Table 8.1 Awarded Points Preview
                  </span>
                  {sportsCalculatedResult.criteriaPending ? (
                    <div className="flex items-center gap-2 mt-1">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800">
                        <span className="h-2 w-2 rounded-full bg-amber-500 animate-pulse" />
                        Pending HOD Confirmation
                      </span>
                      <span className="text-xs text-slate-500 dark:text-[#A3A3A3]">
                        All India medal breakdown requires department review
                      </span>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 mt-1">
                      <span className="text-xl font-extrabold text-blue-600 dark:text-[#FFD84D]">
                        {sportsCalculatedResult.points} Points
                      </span>
                      <span className="text-xs text-slate-500 dark:text-[#A3A3A3]">
                        ({sportPosition} at {sportLevel})
                      </span>
                    </div>
                  )}
                </div>

                {!sportsCalculatedResult.criteriaPending && (
                  <div className="text-right sm:border-l sm:border-slate-200 dark:sm:border-[#292929] sm:pl-4">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-[#A3A3A3] block">
                      Table 8.2 Grade
                    </span>
                    <span className="text-base font-bold text-slate-800 dark:text-[#F5F5F5]">
                      {sportsCalculatedResult.points > 699
                        ? "Grade O (10 GP)"
                        : sportsCalculatedResult.points >= 401
                          ? "Grade A+ (9 GP)"
                          : sportsCalculatedResult.points >= 250
                            ? "Grade A (7 GP)"
                            : sportsCalculatedResult.points >= 91
                              ? "Grade B+ (5 GP)"
                              : sportsCalculatedResult.points >= 21
                                ? "Grade B (3 GP)"
                                : "Grade C (1 GP)"}
                    </span>
                  </div>
                )}
              </div>
              <p className="text-[11px] text-slate-500 dark:text-[#A3A3A3]">
                ℹ️ Sports points are strictly evaluated from official Table 8.1 guidelines. Manual modification of point values is disabled.
              </p>
            </div>
          )}

          {/* 10. ONLINE CERTIFICATIONS */}
          {currentSlug === "online-certifications" && (
            <div className="rounded-xl border border-slate-200 dark:border-[#292929] bg-slate-50/50 dark:bg-[#181818]/40 p-4 space-y-3.5">
              <div className="flex items-center justify-between">
                <span className="text-[13px] font-semibold text-slate-800 dark:text-[#F5F5F5]">
                  Online Course Certifications (IITB Spoken Tutorials &amp; MOOCs)
                </span>
                <span className="text-[10px] font-semibold text-blue-600 dark:text-[#5DD62C]">
                  2 Credits &bull; Categorical
                </span>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="block text-[13px] font-medium text-slate-700 dark:text-[#CFCFCF] mb-1.5">
                    Course Title *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Python for Data Science and Machine Learning"
                    value={onlineCourse}
                    onChange={(e) => setOnlineCourse(e.target.value)}
                    disabled={isSubmitting}
                    className="w-full rounded-xl border border-slate-300 dark:border-[#2e2e2e] bg-white dark:bg-[#202020] px-3 py-2 text-sm font-medium text-slate-900 dark:text-[#F5F5F5] h-10 focus:border-[#337418] dark:focus:border-[#5DD62C] focus:ring-1 focus:ring-[#337418] dark:focus:ring-[#5DD62C] focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[13px] font-medium text-slate-700 dark:text-[#CFCFCF] mb-1.5">
                      Platform / Provider *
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
                      disabled={isSubmitting}
                      className="w-full rounded-xl border border-slate-300 dark:border-[#2e2e2e] bg-white dark:bg-[#202020] px-3 py-2 text-sm font-medium text-slate-900 dark:text-[#F5F5F5] h-10 focus:border-[#337418] dark:focus:border-[#5DD62C] focus:ring-1 focus:ring-[#337418] dark:focus:ring-[#5DD62C] focus:outline-none"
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
                      Completion Date *
                    </label>
                    <input
                      type="date"
                      value={onlineDate}
                      onChange={(e) => setOnlineDate(e.target.value)}
                      disabled={isSubmitting}
                      className="w-full rounded-xl border border-slate-300 dark:border-[#2e2e2e] bg-white dark:bg-[#202020] px-3 py-2 text-sm font-medium text-slate-900 dark:text-[#F5F5F5] h-10 focus:border-[#337418] dark:focus:border-[#5DD62C] focus:ring-1 focus:ring-[#337418] dark:focus:ring-[#5DD62C] focus:outline-none"
                    />
                  </div>
                </div>

                {onlineProvider === "Other Approved Platform" && (
                  <div>
                    <label className="block text-[13px] font-medium text-slate-700 dark:text-[#CFCFCF] mb-1.5">
                      Enter Platform / Provider Name *
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={120}
                      placeholder="Enter the approved platform name"
                      value={onlineCustomProvider}
                      onChange={(e) => setOnlineCustomProvider(e.target.value)}
                      disabled={isSubmitting}
                      className="w-full rounded-xl border border-slate-300 dark:border-[#2e2e2e] bg-white dark:bg-[#202020] px-3 py-2 text-sm font-medium text-slate-900 dark:text-[#F5F5F5] h-10 focus:border-[#337418] dark:focus:border-[#5DD62C] focus:ring-1 focus:ring-[#337418] dark:focus:ring-[#5DD62C] focus:outline-none focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 11. NPTEL */}
          {currentSlug === "nptel-non-credit-transfer" && (
            <div className="rounded-xl border border-slate-200 dark:border-[#292929] bg-slate-50/50 dark:bg-[#181818]/40 p-4 space-y-3.5">
              <div className="flex items-center justify-between">
                <span className="text-[13px] font-semibold text-slate-800 dark:text-[#F5F5F5]">
                  NPTEL Non-Credit Transfer (Table 10.1)
                </span>
                <span className="text-[10px] font-semibold text-blue-600 dark:text-[#5DD62C]">
                  4 Credits &bull; Table 10.1 Tiers
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[13px] font-medium text-slate-700 dark:text-[#CFCFCF] mb-1.5">
                    NPTEL Course Title *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Cloud Computing / Developing Soft Skills"
                    value={nptelCourse}
                    onChange={(e) => setNptelCourse(e.target.value)}
                    disabled={isSubmitting}
                    className="w-full rounded-xl border border-slate-300 dark:border-[#2e2e2e] bg-white dark:bg-[#202020] px-3 py-2 text-sm font-medium text-slate-900 dark:text-[#F5F5F5] h-10 focus:border-[#337418] dark:focus:border-[#5DD62C] focus:ring-1 focus:ring-[#337418] dark:focus:ring-[#5DD62C] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[13px] font-medium text-slate-700 dark:text-[#CFCFCF] mb-1.5">
                    Course Duration *
                  </label>
                  <select
                    value={nptelDuration}
                    onChange={(e) => setNptelDuration(e.target.value)}
                    disabled={isSubmitting}
                    className="w-full rounded-xl border border-slate-300 dark:border-[#2e2e2e] bg-white dark:bg-[#202020] px-3 py-2 text-sm font-medium text-slate-900 dark:text-[#F5F5F5] h-10 focus:border-[#337418] dark:focus:border-[#5DD62C] focus:ring-1 focus:ring-[#337418] dark:focus:ring-[#5DD62C] focus:outline-none"
                  >
                    <option value="4 Weeks">4 Weeks</option>
                    <option value="8 Weeks">8 Weeks</option>
                    <option value="12 Weeks">12 Weeks</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-[13px] font-medium text-slate-700 dark:text-[#CFCFCF] mb-1.5">
                    Certificate Classification (Table 10.1) *
                  </label>
                  <select
                    value={nptelCategory}
                    onChange={(e) => setNptelCategory(e.target.value)}
                    disabled={isSubmitting}
                    className="w-full rounded-xl border border-slate-300 dark:border-[#2e2e2e] bg-white dark:bg-[#202020] px-3 py-2 text-sm font-medium text-slate-900 dark:text-[#F5F5F5] h-10 focus:border-[#337418] dark:focus:border-[#5DD62C] focus:ring-1 focus:ring-[#337418] dark:focus:ring-[#5DD62C] focus:outline-none"
                  >
                    <option value="Topper">Topper (Grade O, 10 GP)</option>
                    <option value="Gold (>=90%)">Gold &gt;= 90% (Grade A+, 9 GP)</option>
                    <option value="Silver (75-89%)">Silver 75%–89% (Grade A, 7 GP)</option>
                    <option value="Elite (60-74%)">Elite 60%–74% (Grade B+, 5 GP)</option>
                    <option value="Successfully Completed (40-59%)">Successfully Completed 40%–59% (Grade B, 3 GP)</option>
                    <option value="Attended (<40%)">Attended &lt; 40% (Grade C, 1 GP)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[13px] font-medium text-slate-700 dark:text-[#CFCFCF] mb-1.5">
                    Final Exam Date *
                  </label>
                  <input
                    type="date"
                    value={nptelDate}
                    onChange={(e) => setNptelDate(e.target.value)}
                    disabled={isSubmitting}
                    className="w-full rounded-xl border border-slate-300 dark:border-[#2e2e2e] bg-white dark:bg-[#202020] px-3 py-2 text-sm font-medium text-slate-900 dark:text-[#F5F5F5] h-10 focus:border-[#337418] dark:focus:border-[#5DD62C] focus:ring-1 focus:ring-[#337418] dark:focus:ring-[#5DD62C] focus:outline-none"
                  />
                </div>
              </div>
            </div>
          )}

          {/* 12. GATE */}
          {currentSlug === "gate" && (
            <div className="rounded-xl border border-slate-200 dark:border-[#292929] bg-slate-50/50 dark:bg-[#181818]/40 p-4 space-y-3.5">
              <div className="flex items-center justify-between">
                <span className="text-[13px] font-semibold text-slate-800 dark:text-[#F5F5F5]">
                  GATE Examination (Table 11.1)
                </span>
                <span className="text-[10px] font-semibold text-blue-600 dark:text-[#5DD62C]">
                  4 Credits &bull; Percentile / Score
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[13px] font-medium text-slate-700 dark:text-[#CFCFCF] mb-1.5">
                    GATE Registration / Roll Number *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. CS25S12345678"
                    value={gateRegNumber}
                    onChange={(e) => setGateRegNumber(e.target.value)}
                    disabled={isSubmitting}
                    className="w-full rounded-xl border border-slate-300 dark:border-[#2e2e2e] bg-white dark:bg-[#202020] px-3 py-2 text-sm font-medium text-slate-900 dark:text-[#F5F5F5] h-10 focus:border-[#337418] dark:focus:border-[#5DD62C] focus:ring-1 focus:ring-[#337418] dark:focus:ring-[#5DD62C] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[13px] font-medium text-slate-700 dark:text-[#CFCFCF] mb-1.5">
                    Exam Result Category (Table 11.1) *
                  </label>
                  <select
                    value={gateCategory}
                    onChange={(e) => setGateCategory(e.target.value)}
                    disabled={isSubmitting}
                    className="w-full rounded-xl border border-slate-300 dark:border-[#2e2e2e] bg-white dark:bg-[#202020] px-3 py-2 text-sm font-medium text-slate-900 dark:text-[#F5F5F5] h-10 focus:border-[#337418] dark:focus:border-[#5DD62C] focus:ring-1 focus:ring-[#337418] dark:focus:ring-[#5DD62C] focus:outline-none"
                  >
                    <option value="Percentile (>90)">Percentile &gt; 90 (Grade O, 10 GP)</option>
                    <option value="Score (>400)">Score &gt; 400 (Grade A+, 9 GP)</option>
                    <option value="Qualified">Qualified (Grade A, 7 GP)</option>
                    <option value="Not Qualified">Not Qualified (Grade B+, 5 GP)</option>
                    <option value="Attended">Attended (Grade B, 3 GP)</option>
                    <option value="Registration">Registration (Grade C, 1 GP)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[13px] font-medium text-slate-700 dark:text-[#CFCFCF] mb-1.5">
                    GATE Score (Optional)
                  </label>
                  <input
                    type="number"
                    min="0"
                    placeholder="e.g. 485"
                    value={gateScore}
                    onChange={(e) => setGateScore(e.target.value)}
                    disabled={isSubmitting}
                    className="w-full rounded-xl border border-slate-300 dark:border-[#2e2e2e] bg-white dark:bg-[#202020] px-3 py-2 text-sm font-medium text-slate-900 dark:text-[#F5F5F5] h-10 focus:border-[#337418] dark:focus:border-[#5DD62C] focus:ring-1 focus:ring-[#337418] dark:focus:ring-[#5DD62C] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[13px] font-medium text-slate-700 dark:text-[#CFCFCF] mb-1.5">
                    Exam Date / Session *
                  </label>
                  <input
                    type="date"
                    value={gateDate}
                    onChange={(e) => setGateDate(e.target.value)}
                    disabled={isSubmitting}
                    className="w-full rounded-xl border border-slate-300 dark:border-[#2e2e2e] bg-white dark:bg-[#202020] px-3 py-2 text-sm font-medium text-slate-900 dark:text-[#F5F5F5] h-10 focus:border-[#337418] dark:focus:border-[#5DD62C] focus:ring-1 focus:ring-[#337418] dark:focus:ring-[#5DD62C] focus:outline-none"
                  />
                </div>
              </div>
            </div>
          )}

          {/* 13. SCOUTS FOR SDGS */}
          {currentSlug === "scouts-for-sdgs" && (
            <div className="rounded-xl border border-slate-200 dark:border-[#292929] bg-slate-50/50 dark:bg-[#181818]/40 p-4 space-y-3.5">
              <div className="flex items-center justify-between">
                <span className="text-[13px] font-semibold text-slate-800 dark:text-[#F5F5F5]">
                  Scouts for SDGs (Table 12.1)
                </span>
                <span className="text-[10px] font-semibold text-blue-600 dark:text-[#5DD62C]">
                  3 Credits &bull; Service Hours
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[13px] font-medium text-slate-700 dark:text-[#CFCFCF] mb-1.5">
                    Activity Classification *
                  </label>
                  <select
                    value={scoutsCategory}
                    onChange={(e) => setScoutsCategory(e.target.value)}
                    disabled={isSubmitting}
                    className="w-full rounded-xl border border-slate-300 dark:border-[#2e2e2e] bg-white dark:bg-[#202020] px-3 py-2 text-sm font-medium text-slate-900 dark:text-[#F5F5F5] h-10 focus:border-[#337418] dark:focus:border-[#5DD62C] focus:ring-1 focus:ring-[#337418] dark:focus:ring-[#5DD62C] focus:outline-none"
                  >
                    <option value="Service (20 hrs)">Service (20 hrs) (Grade O, 10 GP)</option>
                    <option value="Scout Online Courses (2)">Scout Online Courses (2) (Grade A+, 9 GP)</option>
                    <option value="Work on activity">Work on activity (Grade A, 7 GP)</option>
                    <option value="Enroll">Enroll (Grade B, 3 GP)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[13px] font-medium text-slate-700 dark:text-[#CFCFCF] mb-1.5">
                    Service Hours Logged
                  </label>
                  <input
                    type="number"
                    min="0"
                    placeholder="e.g. 20"
                    value={scoutsHours}
                    onChange={(e) => setScoutsHours(e.target.value)}
                    disabled={isSubmitting}
                    className="w-full rounded-xl border border-slate-300 dark:border-[#2e2e2e] bg-white dark:bg-[#202020] px-3 py-2 text-sm font-medium text-slate-900 dark:text-[#F5F5F5] h-10 focus:border-[#337418] dark:focus:border-[#5DD62C] focus:ring-1 focus:ring-[#337418] dark:focus:ring-[#5DD62C] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[13px] font-medium text-slate-700 dark:text-[#CFCFCF] mb-1.5">
                    Initiative / Project Details
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Community Plastic Waste Audit &amp; Cleanup"
                    value={scoutsTitle}
                    onChange={(e) => setScoutsTitle(e.target.value)}
                    disabled={isSubmitting}
                    className="w-full rounded-xl border border-slate-300 dark:border-[#2e2e2e] bg-white dark:bg-[#202020] px-3 py-2 text-sm font-medium text-slate-900 dark:text-[#F5F5F5] h-10 focus:border-[#337418] dark:focus:border-[#5DD62C] focus:ring-1 focus:ring-[#337418] dark:focus:ring-[#5DD62C] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[13px] font-medium text-slate-700 dark:text-[#CFCFCF] mb-1.5">
                    Date of Activity *
                  </label>
                  <input
                    type="date"
                    value={scoutsDate}
                    onChange={(e) => setScoutsDate(e.target.value)}
                    disabled={isSubmitting}
                    className="w-full rounded-xl border border-slate-300 dark:border-[#2e2e2e] bg-white dark:bg-[#202020] px-3 py-2 text-sm font-medium text-slate-900 dark:text-[#F5F5F5] h-10 focus:border-[#337418] dark:focus:border-[#5DD62C] focus:ring-1 focus:ring-[#337418] dark:focus:ring-[#5DD62C] focus:outline-none"
                  />
                </div>
              </div>
            </div>
          )}

          {/* 14. FIT INDIA */}
          {currentSlug === "fit-india-certifications" && (
            <div className="rounded-xl border border-slate-200 dark:border-[#292929] bg-slate-50/50 dark:bg-[#181818]/40 p-4 space-y-3.5">
              <div className="flex items-center justify-between">
                <span className="text-[13px] font-semibold text-slate-800 dark:text-[#F5F5F5]">
                  Fit India Initiatives (Table 13.1)
                </span>
                <span className="text-[10px] font-semibold text-blue-600 dark:text-[#5DD62C]">
                  3 Credits &bull; Score &gt;= 100 for &apos;O&apos;
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[13px] font-medium text-slate-700 dark:text-[#CFCFCF] mb-1.5">
                    Fitness Challenge / Quiz Title *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Fit India Freedom Run / School Fitness Assessment Quiz"
                    value={fitIndiaTitle}
                    onChange={(e) => setFitIndiaTitle(e.target.value)}
                    disabled={isSubmitting}
                    className="w-full rounded-xl border border-slate-300 dark:border-[#2e2e2e] bg-white dark:bg-[#202020] px-3 py-2 text-sm font-medium text-slate-900 dark:text-[#F5F5F5] h-10 focus:border-[#337418] dark:focus:border-[#5DD62C] focus:ring-1 focus:ring-[#337418] dark:focus:ring-[#5DD62C] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[13px] font-medium text-slate-700 dark:text-[#CFCFCF] mb-1.5">
                    FIT INDIA Score (Table 13.1) *
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    required
                    placeholder="e.g. 85"
                    value={fitIndiaScore}
                    onChange={(e) => setFitIndiaScore(e.target.value)}
                    disabled={isSubmitting}
                    className="w-full rounded-xl border border-slate-300 dark:border-[#2e2e2e] bg-white dark:bg-[#202020] px-3 py-2 text-sm font-medium text-slate-900 dark:text-[#F5F5F5] h-10 focus:border-[#337418] dark:focus:border-[#5DD62C] focus:ring-1 focus:ring-[#337418] dark:focus:ring-[#5DD62C] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[13px] font-medium text-slate-700 dark:text-[#CFCFCF] mb-1.5">
                  Event / Quiz Date *
                </label>
                <input
                  type="date"
                  value={fitIndiaDate}
                  onChange={(e) => setFitIndiaDate(e.target.value)}
                  disabled={isSubmitting}
                  className="w-full rounded-xl border border-slate-300 dark:border-[#2e2e2e] bg-white dark:bg-[#202020] px-3 py-2 text-sm font-medium text-slate-900 dark:text-[#F5F5F5] h-10 focus:border-[#337418] dark:focus:border-[#5DD62C] focus:ring-1 focus:ring-[#337418] dark:focus:ring-[#5DD62C] focus:outline-none"
                />
              </div>
            </div>
          )}

          {/* ==================================================================== */}
          {/* Clubs & Organizations Participation (Positioned above certificate)   */}
          {/* ==================================================================== */}
          {currentSlug === "clubs-and-cells" && (
            <div className="rounded-xl border border-slate-200 dark:border-[#337418]/60 bg-slate-50/70 dark:bg-[#337418]/15 p-4 space-y-3.5">
              <div className="flex items-center justify-between">
                <span className="text-[13px] font-semibold text-slate-800 dark:text-[#5DD62C]">
                  Clubs &amp; Organizations Participation
                </span>
                <span className="text-[10px] font-semibold text-slate-500 dark:text-[#5DD62C]">
                  Extracurricular Details
                </span>
              </div>

              {/* Club Name */}
              <div>
                <label className="block text-[13px] font-medium text-slate-700 dark:text-[#CFCFCF] mb-1.5">
                  Organization / Club Name
                </label>
                <input
                  type="text"
                  maxLength={150}
                  placeholder="Enter organization or club name"
                  value={clubName}
                  onChange={(e) => setClubName(e.target.value)}
                  disabled={isSubmitting}
                  className="w-full rounded-xl border border-slate-300 dark:border-[#292929] bg-white dark:bg-[#181818] px-3 py-2 text-xs font-semibold text-slate-900 dark:text-[#F5F5F5] placeholder:text-slate-400 dark:placeholder:text-[#64748B] focus:border-[#FFB347] focus:ring-1 focus:ring-[#FFB347] min-h-[38px]"
                />
              </div>

              {/* Role / Participation Category */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[13px] font-medium text-slate-700 dark:text-[#CFCFCF] mb-1.5">
                    Participation Category
                  </label>
                  <select
                    value={clubRoleCategory}
                    onChange={(e) => setClubRoleCategory(e.target.value)}
                    disabled={isSubmitting}
                    className="w-full rounded-xl border border-slate-300 dark:border-[#292929] bg-white dark:bg-[#181818] px-3 py-2 text-xs font-semibold text-slate-900 dark:text-[#F5F5F5] focus:border-blue-500 focus:ring-1 focus:ring-blue-500 min-h-[38px]"
                  >
                    <option value="Member">Member (100 pts)</option>
                    <option value="Event Participation">Event Participation (100–500 pts)</option>
                    <option value="Winner">Winner (200–700 pts)</option>
                    <option value="MAGIC">MAGIC (200 pts)</option>
                    <option value="Event Coordinator">Event Coordinator (200 pts)</option>
                    <option value="Volunteer">Volunteer (100 pts)</option>
                  </select>
                </div>

                {/* Event Level (conditionally displayed for Event Participation or Winner) */}
                {(clubRoleCategory === "Event Participation" || clubRoleCategory === "Winner") ? (
                  <div>
                    <label className="block text-[13px] font-medium text-slate-700 dark:text-[#CFCFCF] mb-1.5">
                      Event Level
                    </label>
                    <select
                      value={clubEventLevel}
                      onChange={(e) => setClubEventLevel(e.target.value)}
                      disabled={isSubmitting}
                      className="w-full rounded-xl border border-slate-300 dark:border-[#292929] bg-white dark:bg-[#181818] px-3 py-2 text-xs font-semibold text-slate-900 dark:text-[#F5F5F5] focus:border-blue-500 focus:ring-1 focus:ring-blue-500 min-h-[38px]"
                    >
                      <option value="Within College">Within College ({clubRoleCategory === "Winner" ? "200" : "100"} pts)</option>
                      <option value="Within State (Other College)">Within State / Other College ({clubRoleCategory === "Winner" ? "300" : "200"} pts)</option>
                      <option value="National Level (Other State)">National Level / Other State ({clubRoleCategory === "Winner" ? "500" : "300"} pts)</option>
                      <option value="International Level (In College / Others)">International Level / In College ({clubRoleCategory === "Winner" ? "600" : "400"} pts)</option>
                      <option value="International Level (Other Country)">International Level / Other Country ({clubRoleCategory === "Winner" ? "700" : "500"} pts)</option>
                    </select>
                  </div>
                ) : (
                  <div>
                    <label className="block text-[13px] font-medium text-slate-700 dark:text-[#CFCFCF] mb-1.5">
                      Completion / Activity Date
                    </label>
                    <input
                      type="date"
                      value={clubDate}
                      onChange={(e) => setClubDate(e.target.value)}
                      disabled={isSubmitting}
                      className="w-full rounded-xl border border-slate-300 dark:border-[#2e2e2e] bg-white dark:bg-[#202020] px-3 py-2 text-sm font-medium text-slate-900 dark:text-[#F5F5F5] h-10 focus:border-[#337418] dark:focus:border-[#5DD62C] focus:ring-1 focus:ring-[#337418] dark:focus:ring-[#5DD62C] focus:outline-none"
                    />
                  </div>
                )}
              </div>

              {/* Event Title and Date for Event Coordinator, Volunteer, Participation, or Winner */}
              {clubRoleCategory === "Event Coordinator" && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block text-[13px] font-medium text-slate-700 dark:text-[#CFCFCF] mb-1.5">
                      Activity Title <span className="text-amber-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Technical Symposium / Annual Hackathon / Workshop Coordinator"
                      value={clubActivityTitle}
                      onChange={(e) => setClubActivityTitle(e.target.value)}
                      disabled={isSubmitting}
                      className="w-full rounded-xl border border-slate-300 dark:border-[#292929] bg-white dark:bg-[#181818] px-3 py-2 text-xs text-slate-900 dark:text-[#F5F5F5] focus:border-amber-500 focus:ring-1 focus:ring-amber-500 min-h-[38px]"
                    />
                  </div>
                </div>
              )}
              {clubRoleCategory === "Volunteer" && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[13px] font-medium text-slate-700 dark:text-[#CFCFCF] mb-1.5">
                      Activity Title <span className="text-amber-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. National Conference Volunteer / Blood Donation Drive Volunteer"
                      value={clubActivityTitle}
                      onChange={(e) => setClubActivityTitle(e.target.value)}
                      disabled={isSubmitting}
                      className="w-full rounded-xl border border-slate-300 dark:border-[#292929] bg-white dark:bg-[#181818] px-3 py-2 text-xs text-slate-900 dark:text-[#F5F5F5] focus:border-amber-500 focus:ring-1 focus:ring-amber-500 min-h-[38px]"
                    />
                  </div>
                  <div>
                    <label className="block text-[13px] font-medium text-slate-700 dark:text-[#CFCFCF] mb-1.5">
                      Event Date *
                    </label>
                    <input
                      type="date"
                      required
                      value={clubDate}
                      onChange={(e) => setClubDate(e.target.value)}
                      disabled={isSubmitting}
                      className="w-full rounded-xl border border-slate-300 dark:border-[#292929] bg-white dark:bg-[#181818] px-3 py-2 text-xs text-slate-900 dark:text-[#F5F5F5] focus:border-amber-500 focus:ring-1 focus:ring-amber-500 min-h-[38px]"
                    />
                  </div>
                </div>
              )}
              {(clubRoleCategory === "Event Participation" || clubRoleCategory === "Winner") && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[13px] font-medium text-slate-700 dark:text-[#CFCFCF] mb-1.5">
                      Activity Title <span className="text-amber-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Inter-College Hackathon / Technical Quiz"
                      value={clubActivityTitle}
                      onChange={(e) => setClubActivityTitle(e.target.value)}
                      disabled={isSubmitting}
                      className="w-full rounded-xl border border-slate-300 dark:border-[#292929] bg-white dark:bg-[#181818] px-3 py-2 text-xs text-slate-900 dark:text-[#F5F5F5] focus:border-amber-500 focus:ring-1 focus:ring-amber-500 min-h-[38px]"
                    />
                  </div>
                  <div>
                    <label className="block text-[13px] font-medium text-slate-700 dark:text-[#CFCFCF] mb-1.5">
                      Event Date *
                    </label>
                    <input
                      type="date"
                      required
                      value={clubDate}
                      onChange={(e) => setClubDate(e.target.value)}
                      disabled={isSubmitting}
                      className="w-full rounded-xl border border-slate-300 dark:border-[#292929] bg-white dark:bg-[#181818] px-3 py-2 text-xs text-slate-900 dark:text-[#F5F5F5] focus:border-amber-500 focus:ring-1 focus:ring-amber-500 min-h-[38px]"
                    />
                  </div>
                </div>
              )}

              {/* Simple Credit Points Indicator */}
              <div className="p-3 rounded-lg bg-white dark:bg-[#181818] border border-blue-200/80 dark:border-[#337418]/40 flex items-center justify-between">
                <div>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 block">Credit Points:</span>
                  <span className="text-sm font-bold text-blue-700 dark:text-[#5DD62C]">
                    {clubsCalculatedPoints} Points
                  </span>
                </div>
                <span className="text-[10px] text-slate-500 dark:text-slate-400 text-right">
                  Mentor will verify details before final award
                </span>
              </div>
            </div>
          )}
        </div>

        {/* ==================================================================== */}
        {/* Section 3 — Supporting Evidence (Internship Dual PDF vs Standard)     */}
        {/* ==================================================================== */}
        {currentSlug === "internship" ? (
          <div className="space-y-4 pt-3">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-border-subtle">
              <div className="flex items-center gap-2.5">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-accent-subtle text-accent text-xs font-semibold shrink-0">
                  3
                </span>
                <h3 className="text-sm font-semibold text-text-primary uppercase tracking-wide">
                  Internship Documents
                </h3>
              </div>
              <span className="text-xs font-medium text-text-secondary">
                Both PDFs required (up to 5 MB each)
              </span>
            </div>

            {/* Document 1 — Internship Offer Letter */}
            <div className="rounded-lg border border-border-subtle bg-surface-elevated p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="internship-offer-letter-input"
                  className="text-sm font-semibold text-text-primary"
                >
                  1. Offer Letter <span className="text-rose-600">*</span>
                </label>
                <span
                  className={`px-2 py-0.5 rounded text-[11px] font-medium border ${
                    offerLetterFile
                      ? "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800"
                      : offerLetterError
                      ? "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800"
                      : "bg-surface text-text-secondary border-border-subtle"
                  }`}
                >
                  {isSubmitting && offerLetterFile
                    ? "Uploading..."
                    : offerLetterFile
                    ? "Ready"
                    : offerLetterError
                    ? "Failed"
                    : "Pending"}
                </span>
              </div>

              <input
                ref={offerLetterInputRef}
                id="internship-offer-letter-input"
                type="file"
                accept=".pdf,application/pdf"
                disabled={isSubmitting}
                onChange={(e) => {
                  const f = e.target.files?.[0] || null;
                  handleInternshipFileSelect("offer_letter", f);
                }}
                className="hidden"
              />

              {!offerLetterFile ? (
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => offerLetterInputRef.current?.click()}
                  className="w-full rounded-md border border-dashed border-border hover:border-accent bg-surface px-4 py-3 text-left flex items-center justify-between gap-3 transition-colors cursor-pointer"
                >
                  <div>
                    <p className="text-xs font-medium text-text-primary">
                      Upload Offer Letter PDF
                    </p>
                    <p className="text-[11px] text-text-muted mt-0.5">
                      Official internship offer letter (PDF only, max 5 MB)
                    </p>
                  </div>
                  <span className="px-3 py-1.5 rounded bg-accent text-accent-foreground text-xs font-medium shrink-0">
                    Choose PDF
                  </span>
                </button>
              ) : (
                <div className="flex items-center justify-between gap-3 rounded-md border border-border-subtle bg-surface px-3.5 py-2.5">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-text-primary truncate">
                      {offerLetterFile.name}
                    </p>
                    <p className="text-[11px] text-text-muted">
                      {formatFileSize(offerLetterFile.size)} &bull; Offer Letter PDF
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={isSubmitting}
                      onClick={() => offerLetterInputRef.current?.click()}
                      className="px-2.5 py-1 rounded border border-border text-xs font-medium text-text-primary hover:bg-surface-hover cursor-pointer"
                    >
                      Replace
                    </button>
                    <button
                      type="button"
                      disabled={isSubmitting}
                      onClick={() => handleInternshipFileSelect("offer_letter", null)}
                      className="px-2.5 py-1 rounded border border-rose-200 dark:border-rose-900/60 text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              )}
              {offerLetterError && (
                <p className="text-xs text-rose-600 dark:text-rose-400">{offerLetterError}</p>
              )}
            </div>

            {/* Document 2 — Internship Completion Certificate */}
            <div className="rounded-lg border border-border-subtle bg-surface-elevated p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="internship-completion-cert-input"
                  className="text-sm font-semibold text-text-primary"
                >
                  2. Completion Certificate <span className="text-rose-600">*</span>
                </label>
                <span
                  className={`px-2 py-0.5 rounded text-[11px] font-medium border ${
                    completionCertFile
                      ? "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800"
                      : completionCertError
                      ? "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800"
                      : "bg-surface text-text-secondary border-border-subtle"
                  }`}
                >
                  {isSubmitting && completionCertFile
                    ? "Uploading..."
                    : completionCertFile
                    ? "Ready"
                    : completionCertError
                    ? "Failed"
                    : "Pending"}
                </span>
              </div>

              <input
                ref={completionCertInputRef}
                id="internship-completion-cert-input"
                type="file"
                accept=".pdf,application/pdf"
                disabled={isSubmitting}
                onChange={(e) => {
                  const f = e.target.files?.[0] || null;
                  handleInternshipFileSelect("completion_certificate", f);
                }}
                className="hidden"
              />

              {!completionCertFile ? (
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => completionCertInputRef.current?.click()}
                  className="w-full rounded-md border border-dashed border-border hover:border-accent bg-surface px-4 py-3 text-left flex items-center justify-between gap-3 transition-colors cursor-pointer"
                >
                  <div>
                    <p className="text-xs font-medium text-text-primary">
                      Upload Completion Certificate PDF
                    </p>
                    <p className="text-[11px] text-text-muted mt-0.5">
                      Official internship completion certificate (PDF only, max 5 MB)
                    </p>
                  </div>
                  <span className="px-3 py-1.5 rounded bg-accent text-accent-foreground text-xs font-medium shrink-0">
                    Choose PDF
                  </span>
                </button>
              ) : (
                <div className="flex items-center justify-between gap-3 rounded-md border border-border-subtle bg-surface px-3.5 py-2.5">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-text-primary truncate">
                      {completionCertFile.name}
                    </p>
                    <p className="text-[11px] text-text-muted">
                      {formatFileSize(completionCertFile.size)} &bull; Completion Certificate PDF
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={isSubmitting}
                      onClick={() => completionCertInputRef.current?.click()}
                      className="px-2.5 py-1 rounded border border-border text-xs font-medium text-text-primary hover:bg-surface-hover cursor-pointer"
                    >
                      Replace
                    </button>
                    <button
                      type="button"
                      disabled={isSubmitting}
                      onClick={() => handleInternshipFileSelect("completion_certificate", null)}
                      className="px-2.5 py-1 rounded border border-rose-200 dark:border-rose-900/60 text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              )}
              {completionCertError && (
                <p className="text-xs text-rose-600 dark:text-rose-400">{completionCertError}</p>
              )}
            </div>
          </div>
        ) : (
        <div className="space-y-3 pt-3">
          <div className="flex items-center gap-2.5 pb-2 border-b border-slate-100 dark:border-[#292929]">
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-emerald-100 dark:bg-[#5DD62C]/20 text-[#2a6113] dark:text-[#5DD62C] text-xs font-bold shrink-0">
              3
            </span>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-[#F8F8F8]">
              Supporting Evidence
            </h3>
          </div>
          <div className="flex items-center justify-between gap-2">
            <label className="block text-[13px] font-medium text-slate-700 dark:text-[#CFCFCF]">
              {currentSlug === "academics-gpa"
                ? "Marksheet / Grade Sheet"
                : "Certificate / Proof"}
            </label>
            <span
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium border ${certificateStatus === "uploaded"
                ? isPdfRequired
                  ? "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800"
                  : "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-[#337418]/25 dark:text-[#5DD62C] dark:border-[#337418]"
                : certificateStatus === "yet_to_receive"
                  ? "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800"
                  : "bg-slate-100 text-slate-600 border-slate-200 dark:bg-[#202020] dark:text-slate-300 dark:border-[#2e2e2e]"
                }`}
            >
              {certificateStatus === "uploaded"
                ? isPdfRequired
                  ? "Mandatory • Up to 5 MB"
                  : "Optional • Up to 5 MB"
                : certificateStatus === "yet_to_receive"
                  ? "Pending Issuance"
                  : "No Certificate"}
            </span>
          </div>

          {/* Three Clear Options */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <button
              type="button"
              onClick={() => {
                setCertificateStatus("uploaded");
                setFileError(null);
              }}
              disabled={isSubmitting}
              className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${certificateStatus === "uploaded"
                ? "border-emerald-600 bg-emerald-50/60 dark:bg-[#337418]/20 dark:border-[#5DD62C] shadow-2xs ring-1 ring-emerald-500/35 dark:ring-[#5DD62C]/35"
                : "border-slate-200 dark:border-[#292929] bg-white dark:bg-[#181818] hover:border-slate-300 dark:hover:border-[#3a3a3a]"
                }`}
            >
              <div className="flex items-center gap-2 mb-0.5">
                <div
                  className={`h-4 w-4 rounded-full border flex items-center justify-center shrink-0 ${certificateStatus === "uploaded"
                    ? "border-emerald-600 bg-emerald-600 dark:border-[#5DD62C] dark:bg-[#5DD62C] text-white"
                    : "border-slate-300 dark:border-[#404040]"
                    }`}
                >
                  {certificateStatus === "uploaded" && (
                    <div className="h-1.5 w-1.5 rounded-full bg-white dark:bg-[#0F0F0F]" />
                  )}
                </div>
                <span className="text-[13px] font-semibold text-slate-900 dark:text-[#F5F5F5]">
                  Upload Document
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-[#A3A3A3] leading-snug pl-6">
                Attach official certificate
              </p>
            </button>

            <button
              type="button"
              onClick={() => {
                setCertificateStatus("yet_to_receive");
                setFileError(null);
                setEvidenceFile(null);
              }}
              disabled={isSubmitting}
              className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${certificateStatus === "yet_to_receive"
                ? "border-amber-600 bg-amber-50/70 dark:bg-amber-950/40 dark:border-amber-500 shadow-2xs ring-1 ring-amber-500"
                : "border-slate-200 dark:border-[#292929] bg-white dark:bg-[#181818] hover:border-slate-300 dark:hover:border-slate-600"
                }`}
            >
              <div className="flex items-center gap-2 mb-1">
                <div
                  className={`h-4 w-4 rounded-full border flex items-center justify-center shrink-0 ${certificateStatus === "yet_to_receive"
                    ? "border-amber-600 bg-amber-600 text-white"
                    : "border-slate-300 dark:border-slate-600"
                    }`}
                >
                  {certificateStatus === "yet_to_receive" && (
                    <div className="h-1.5 w-1.5 rounded-full bg-white" />
                  )}
                </div>
                <span className="text-xs font-bold text-slate-900 dark:text-[#F5F5F5]">
                  Yet to Receive
                </span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-[#A3A3A3] leading-snug pl-6">
                Certificate not yet issued by organizer.
              </p>
            </button>

            <button
              type="button"
              onClick={() => {
                setCertificateStatus("not_provided");
                setFileError(null);
                setEvidenceFile(null);
              }}
              disabled={isSubmitting}
              className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${certificateStatus === "not_provided"
                ? "border-slate-700 bg-slate-100 dark:bg-[#181818] dark:border-slate-500 shadow-2xs ring-1 ring-slate-500"
                : "border-slate-200 dark:border-[#292929] bg-white dark:bg-[#181818] hover:border-slate-300 dark:hover:border-slate-600"
                }`}
            >
              <div className="flex items-center gap-2 mb-1">
                <div
                  className={`h-4 w-4 rounded-full border flex items-center justify-center shrink-0 ${certificateStatus === "not_provided"
                    ? "border-slate-700 bg-slate-700 text-white dark:border-slate-400 dark:bg-slate-400"
                    : "border-slate-300 dark:border-slate-600"
                    }`}
                >
                  {certificateStatus === "not_provided" && (
                    <div className="h-1.5 w-1.5 rounded-full bg-white dark:bg-slate-900" />
                  )}
                </div>
                <span className="text-xs font-bold text-slate-900 dark:text-[#F5F5F5]">
                  No Certificate
                </span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-[#A3A3A3] leading-snug pl-6">
                No certificate issued for this activity.
              </p>
            </button>
          </div>

          {/* Conditional file uploader / reassurance message */}
          {certificateStatus === "uploaded" && (
            <div>
              {isPdfDisabled && (
                <p className="text-xs text-slate-500 dark:text-[#A3A3A3] mb-2">
                  Evidence document upload is disabled for this component. Submit directly.
                </p>
              )}

              {!isPdfDisabled && (
                <>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept={allowOtherEvidence ? ".pdf,application/pdf,image/png,image/jpeg,.png,.jpg,.jpeg" : ".pdf,application/pdf"}
                    disabled={isSubmitting}
                    onChange={(e) => {
                      if (e.target.files && e.target.files.length > 0) {
                        handleFileSelect(e.target.files[0]);
                      }
                    }}
                    className="hidden"
                    id="evidence-pdf-input"
                  />

                  {!evidenceFile ? (
                    <div
                      onDragOver={handleDragOver}
                      onDragLeave={handleDragLeave}
                      onDrop={handleDrop}
                      onClick={() => {
                        if (!isSubmitting && fileInputRef.current) {
                          fileInputRef.current.click();
                        }
                      }}
                      className={`rounded-xl border border-dashed p-3.5 text-center cursor-pointer transition-colors ${isDragging
                        ? "border-[#337418] bg-emerald-50/50 dark:border-[#5DD62C] dark:bg-[#337418]/15"
                        : fileError
                          ? "border-rose-300 dark:border-rose-900/60 bg-rose-50/50 dark:bg-rose-950/20"
                          : "border-slate-300 dark:border-[#2e2e2e] hover:border-[#337418] dark:hover:border-[#5DD62C] bg-slate-50/50 dark:bg-[#141414]"
                        }`}
                    >
                      <div className="mx-auto flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 dark:bg-[#337418]/30 text-[#337418] dark:text-[#5DD62C] mb-1.5">
                        <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={1.8}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
                        </svg>
                      </div>
                      <p className="text-[13px] font-medium text-slate-800 dark:text-[#F5F5F5]">
                        Drop {allowOtherEvidence ? "file" : "PDF"} here or tap to browse
                      </p>
                      <p className="text-xs text-slate-500 dark:text-[#A3A3A3] mt-0.5">
                        {allowOtherEvidence ? "PDF, PNG, or JPG up to 5 MB" : "PDF up to 5 MB"}
                      </p>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between p-3 rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/60 dark:bg-emerald-950/30">
                      <div className="flex items-center gap-2.5 truncate">
                        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-600 text-white font-bold text-[9px] shrink-0">
                          FILE
                        </div>
                        <div className="truncate">
                          <p className="text-xs font-bold text-slate-900 dark:text-[#F5F5F5] truncate">
                            {evidenceFile.name}
                          </p>
                          <p className="text-[10px] text-slate-500 dark:text-[#A3A3A3]">
                            {formatFileSize(evidenceFile.size)} &bull; Ready for upload
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleFileSelect(null)}
                        disabled={isSubmitting}
                        className="rounded-lg p-1.5 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-white dark:hover:bg-[#181818] transition-colors cursor-pointer"
                        title="Remove selected file"
                      >
                        <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                        </svg>
                      </button>
                    </div>
                  )}

                  {fileError && (
                    <p className="text-[11px] text-rose-600 dark:text-rose-400 mt-1 font-medium">{fileError}</p>
                  )}
                </>
              )}
            </div>
          )}

          {certificateStatus === "yet_to_receive" && (
            <div className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/30 p-3.5 flex items-start gap-2.5">
              <svg className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <div className="text-xs leading-relaxed text-amber-900 dark:text-amber-200">
                <p className="font-semibold">Certificate Pending Issuance</p>
                <p className="mt-0.5 text-[11px] text-amber-800 dark:text-amber-300/90">
                  You can submit this activity now for mentor review. Upload the certificate later once received from the organizer.
                </p>
              </div>
            </div>
          )}

          {certificateStatus === "not_provided" && (
            <div className="rounded-xl border border-slate-200 dark:border-[#292929] bg-slate-50 dark:bg-[#181818]/70 p-3.5 flex items-start gap-2.5">
              <svg className="h-4 w-4 text-slate-500 dark:text-[#A3A3A3] shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <div className="text-xs leading-relaxed text-slate-700 dark:text-[#CBD5E1]">
                <p className="font-semibold text-slate-900 dark:text-[#F5F5F5]">Activity Without Certificate</p>
                <p className="mt-0.5 text-[11px] text-slate-600 dark:text-[#94A3B8]">
                  This activity will be submitted without a certificate. Mentor will verify participation based on details provided.
                </p>
              </div>
            </div>
          )}
        </div>
        )}

        {/* Additional Remarks */}
        <div className="space-y-2.5 pt-2">
          <div className="flex items-center gap-2.5 pb-2 border-b border-slate-100 dark:border-[#292929]">
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-emerald-100 dark:bg-[#5DD62C]/20 text-[#2a6113] dark:text-[#5DD62C] text-xs font-bold shrink-0">
              4
            </span>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-[#F8F8F8]">
              Additional Remarks
            </h3>
          </div>
          <div className="flex items-center justify-between mb-1">
            <label htmlFor="submission-remarks" className="block text-[13px] font-medium text-slate-700 dark:text-[#CFCFCF]">
              Remarks (Optional)
            </label>
            <span className="text-xs text-slate-400 dark:text-[#A3A3A3]">
              {remarks.length} / 500
            </span>
          </div>
          <textarea
            id="submission-remarks"
            rows={3}
            maxLength={500}
            value={remarks}
            onChange={(e) => setRemarks(e.target.value)}
            disabled={isSubmitting}
            placeholder="Optional context about your activity or participation..."
            className="w-full rounded-xl border border-slate-300 dark:border-[#2e2e2e] bg-white dark:bg-[#202020] px-3.5 py-2.5 text-sm text-slate-900 dark:text-[#F8F8F8] placeholder:text-slate-400 dark:placeholder-[#808080] focus:border-[#337418] dark:focus:border-[#5DD62C] focus:ring-1 focus:ring-[#337418] dark:focus:ring-[#5DD62C] focus:outline-none resize-none transition-colors"
          />
        </div>

        {/* Progress Step while Submitting */}
        {isSubmitting && submissionStep && (
          <div className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/60 dark:bg-amber-950/30 p-3 flex items-center gap-2.5 text-xs text-amber-800 dark:text-amber-300">
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-amber-600 dark:border-amber-400 border-t-transparent shrink-0" />
            <span className="font-medium">{submissionStep}</span>
          </div>
        )}

        {/* Actions */}
        <div className="pt-4 border-t border-slate-200 dark:border-[#292929]">
          <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5 pb-1">
            <button
              type="button"
              onClick={handleCancel}
              disabled={isSubmitting}
              className="w-full sm:w-auto rounded-xl px-4 h-10 text-sm font-medium text-slate-500 dark:text-[#A3A3A3] hover:text-slate-900 dark:hover:text-[#F8F8F8] hover:bg-slate-100/80 dark:hover:bg-[#202020] transition-colors cursor-pointer"
            >
              Cancel
            </button>

            <button
              type="button"
              onClick={() => handleSubmit(false)}
              disabled={Boolean(lockedRequest?.is_submitted) || isSubmitting || semesterLoading || isComponentLocked || isDefaultDisabled || !semesterId}
              className="w-full sm:w-auto rounded-xl border border-slate-300 dark:border-[#2e2e2e] bg-transparent hover:bg-slate-50 dark:hover:bg-[#222222] px-4 h-10 text-sm font-medium text-slate-700 dark:text-[#E5E5E5] transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Save as Draft
            </button>

            <button
              type="submit"
              disabled={Boolean(lockedRequest?.is_submitted) || isSubmitting || semesterLoading || isComponentLocked || isDefaultDisabled || !semesterId}
              id="btn-submit-achievement"
              className={`w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl px-5 h-10 text-sm font-semibold shadow-2xs transition-colors ${isDefaultDisabled || isComponentLocked
                ? "bg-slate-400 dark:bg-slate-700 text-white cursor-not-allowed opacity-60"
                : "bg-[#337418] hover:bg-[#295f13] active:bg-[#235210] text-white dark:bg-[#5DD62C] dark:hover:bg-[#4ec224] dark:text-[#0F0F0F] cursor-pointer"
                }`}
            >
              {isDefaultDisabled ? (
                <>
                  <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2}>
                    <rect width="18" height="11" x="3" y="11" rx="2" ry="2" />
                    <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                  </svg>
                  <span>Semester Closed</span>
                </>
              ) : isComponentLocked ? (
                <>
                  <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2}>
                    <rect width="18" height="11" x="3" y="11" rx="2" ry="2" />
                    <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                  </svg>
                  <span>Component Locked</span>
                </>
              ) : isSubmitting ? (
                <>
                  <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent" />
                  <span>Submitting...</span>
                </>
              ) : (
                <>
                  <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" />
                  </svg>
                  <span>{currentSlug === "internship" ? "Submit Internship Documents" : "Submit for Verification"}</span>
                </>
              )}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};

export const SubmitAchievementModal: React.FC<SubmitAchievementModalProps> = ({
  isOpen,
  onClose,
  components,
  initialComponentId,
  initialSemesterId,
  lockedRequest = null,
  token,
  onSubmit,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto" role="dialog" aria-modal="true">
      <div
        onClick={onClose}
        className="fixed inset-0 bg-slate-900/60 dark:bg-black/80 backdrop-blur-xs transition-opacity"
      />
      <div className="flex min-h-full items-end sm:items-center justify-center p-0 sm:p-4 text-center">
        <SubmitAchievementFormContent
          components={components}
          initialComponentId={initialComponentId}
          initialSemesterId={initialSemesterId}
          lockedRequest={lockedRequest}
          token={token}
          onSubmit={onSubmit}
          onClose={onClose}
        />
      </div>
    </div>
  );
};
