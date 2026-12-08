// ==============================================================================
// CCE PGPA Component Submission Requests API Client
// ==============================================================================

import { API_BASE_URL, getStoredToken, ApiError } from "@/lib/api-client";
import {
  ComponentRequestAudienceSummary,
  ComponentRequestCreatePayload,
  ComponentRequestUpdatePayload,
  ComponentSubmissionRequestDetail,
  ComponentSubmissionRequestItem,
  StudentSubmissionRequestItem,
} from "@/types/component-requests";

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const url = `${API_BASE_URL}${path.startsWith("/") ? path : `/${path}`}`;
  const authToken = getStoredToken();
  const headers: Record<string, string> = {
    Accept: "application/json",
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string>),
  };

  if (authToken) {
    headers["Authorization"] = `Bearer ${authToken}`;
  }

  const response = await fetch(url, { ...options, headers });

  if (!response.ok) {
    let errorMessage = `Request failed with status ${response.status}`;
    try {
      const errorData = await response.json();
      if (errorData.detail) {
        errorMessage =
          typeof errorData.detail === "string"
            ? errorData.detail
            : JSON.stringify(errorData.detail);
      }
    } catch {
      // Fallback to default message
    }
    throw new ApiError(errorMessage, response.status);
  }

  return (await response.json()) as T;
}

export const componentRequestsApi = {
  // HOD & Admin Endpoints
  getAudienceSummary: async (): Promise<ComponentRequestAudienceSummary> => {
    return request<ComponentRequestAudienceSummary>("/component-requests/audience-summary");
  },

  listRequests: async (filters?: {
    status?: string;
    component_id?: string;
    semester_id?: string;
    search?: string;
  }): Promise<{ requests: ComponentSubmissionRequestItem[]; count: number }> => {
    const params = new URLSearchParams();
    if (filters?.status && filters.status !== "all") params.set("status", filters.status);
    if (filters?.component_id && filters.component_id !== "all")
      params.set("component_id", filters.component_id);
    if (filters?.semester_id && filters.semester_id !== "all")
      params.set("semester_id", filters.semester_id);
    if (filters?.search) params.set("search", filters.search);
    const qs = params.toString();
    return request<{ requests: ComponentSubmissionRequestItem[]; count: number }>(
      `/component-requests${qs ? `?${qs}` : ""}`
    );
  },

  getRequestDetail: async (id: string): Promise<ComponentSubmissionRequestDetail> => {
    return request<ComponentSubmissionRequestDetail>(`/component-requests/${id}`);
  },

  createRequest: async (
    payload: ComponentRequestCreatePayload
  ): Promise<ComponentSubmissionRequestItem> => {
    return request<ComponentSubmissionRequestItem>("/component-requests", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  updateRequest: async (
    id: string,
    payload: ComponentRequestUpdatePayload
  ): Promise<ComponentSubmissionRequestItem> => {
    return request<ComponentSubmissionRequestItem>(`/component-requests/${id}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    });
  },

  publishRequest: async (
    id: string
  ): Promise<{ message: string; request: ComponentSubmissionRequestItem }> => {
    return request<{ message: string; request: ComponentSubmissionRequestItem }>(
      `/component-requests/${id}/publish`,
      { method: "POST" }
    );
  },

  closeRequest: async (
    id: string
  ): Promise<{ message: string; request: ComponentSubmissionRequestItem }> => {
    return request<{ message: string; request: ComponentSubmissionRequestItem }>(
      `/component-requests/${id}/close`,
      { method: "POST" }
    );
  },

  archiveRequest: async (
    id: string
  ): Promise<{ message: string; request: ComponentSubmissionRequestItem }> => {
    return request<{ message: string; request: ComponentSubmissionRequestItem }>(
      `/component-requests/${id}/archive`,
      { method: "POST" }
    );
  },

  deleteRequest: async (
    id: string
  ): Promise<{ action: string; id?: string; message: string }> => {
    return request<{ action: string; id?: string; message: string }>(`/component-requests/${id}`, {
      method: "DELETE",
    });
  },

  deleteDraftRequest: async (id: string): Promise<{ action: string; message: string }> => {
    return componentRequestsApi.deleteRequest(id);
  },

  // Student Endpoints
  listStudentRequests: async (): Promise<{
    requests: StudentSubmissionRequestItem[];
    count: number;
    unread_count: number;
  }> => {
    return request<{
      requests: StudentSubmissionRequestItem[];
      count: number;
      unread_count: number;
    }>("/student/submission-requests");
  },

  getStudentRequest: async (
    id: string,
    markRead = false
  ): Promise<StudentSubmissionRequestItem> => {
    return request<StudentSubmissionRequestItem>(
      `/student/submission-requests/${id}${markRead ? "?mark_read=true" : ""}`
    );
  },

  markRequestRead: async (id: string): Promise<{ message: string; read_at: string }> => {
    return request<{ message: string; read_at: string }>(
      `/student/submission-requests/${id}/read`,
      { method: "POST" }
    );
  },
};
