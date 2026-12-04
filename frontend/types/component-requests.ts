// ==============================================================================
// CCE PGPA Component Submission Request & Notification Types
// ==============================================================================

export type ComponentSubmissionRequestStatus =
  | "draft"
  | "active"
  | "closed"
  | "archived"
  | "expired";

export interface ComponentRequestAudienceSummary {
  target_audience: string;
  label: string;
  recipient_count: number;
}

export interface ComponentSubmissionRequestItem {
  id: string;
  title: string;
  message: string;
  component_id: string;
  component_name: string;
  component_slug: string;
  semester_id: string;
  semester_number: number;
  semester_display_name: string;
  deadline: string;
  deadline_ist: string;
  status: "draft" | "active" | "closed" | "archived";
  effective_status: ComponentSubmissionRequestStatus;
  notification_id?: string | null;
  target_audience: string;
  created_by?: string | null;
  creator_name?: string | null;
  created_at: string;
  updated_at: string;
  published_at?: string | null;
  closed_at?: string | null;
  archived_at?: string | null;
  total_recipients: number;
  submitted_count: number;
  pending_count: number;
  read_count: number;
  is_deadline_passed: boolean;
}

export interface ComponentRequestRecipientItem {
  id: string;
  request_id: string;
  student_id: string;
  student_name: string;
  student_email: string;
  register_number: string;
  section?: string | null;
  year?: number | null;
  mentor_name?: string | null;
  read_at?: string | null;
  submitted_at?: string | null;
  achievement_id?: string | null;
  submission_status: "pending" | "submitted";
}

export interface ComponentSubmissionRequestDetail extends ComponentSubmissionRequestItem {
  recipients: ComponentRequestRecipientItem[];
}

export interface ComponentRequestCreatePayload {
  title: string;
  message: string;
  component_id: string;
  semester_id: string;
  deadline: string;
  publish_immediately?: boolean;
  idempotency_key?: string;
}

export interface ComponentRequestUpdatePayload {
  title?: string;
  message?: string;
  component_id?: string;
  semester_id?: string;
  deadline?: string;
}

export interface StudentSubmissionRequestItem {
  id: string;
  title: string;
  message: string;
  component_id: string;
  component_name: string;
  component_slug: string;
  semester_id: string;
  semester_number: number;
  semester_display_name: string;
  semester_is_enabled: boolean;
  deadline: string;
  deadline_ist: string;
  status: "active" | "closed" | "archived" | "expired";
  notification_id?: string | null;
  published_at?: string | null;
  is_read: boolean;
  read_at?: string | null;
  submission_status: "pending" | "submitted";
  is_submitted: boolean;
  submitted_at?: string | null;
  achievement_id?: string | null;
  is_deadline_passed: boolean;
  can_submit: boolean;
  submission_disabled_reason?: string | null;
}
