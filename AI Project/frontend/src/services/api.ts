const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://localhost:4000/api/v1";

export interface SourceCitation {
  id: string;
  content: string;
  filename: string;
  page: number;
  similarity: number;
}

export interface QueryResponse {
  answer: string;
  sources: SourceCitation[];
  session_id?: string;
  suggestions?: string[];
}

export interface UploadResponse {
  status: string;
  message: string;
  filename: string;
}

export interface IngestionStatus {
  status: "queued" | "processing" | "completed" | "failed" | "unknown";
  chunks_count: number;
  error: string | null;
}

export interface DocumentSummary {
  filename: string;
  chunk_count: number;
  added_at: number;
  category?: string;
}

export interface AnalyticsHistoryEntry {
  type: "ingestion" | "query";
  timestamp: string;
  filename?: string;
  chunks_count?: number;
  status?: string;
  error?: string | null;
  query?: string;
  latency_ms?: number;
  relevance_score?: number;
  session_id?: string;
}

export interface AuditLogEntry {
  type: "audit";
  event_type: string;
  username: string;
  role: string;
  target: string;
  status: string;
  details: string;
  timestamp: string;
}

export interface AnalyticsStats {
  total_queries: number;
  average_latency_ms: number;
  average_relevance_score: number;
  recent_ingestions: AnalyticsHistoryEntry[];
  recent_queries: AnalyticsHistoryEntry[];
  recent_audit_logs?: AuditLogEntry[];
}

export interface UserResponse {
  username: string;
  role: string;
  avatar: string;
}

// 1. Session Authentication API Calls
export async function loginUser(username: string, accessCode: string): Promise<UserResponse> {
  const response = await fetch(`${API_BASE_URL}/auth/login`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ username, password: accessCode }),
    credentials: "include",
  });

  if (!response.ok) {
    const errorText = await response.text();
    let message = "Invalid credentials";
    try {
      const errJson = JSON.parse(errorText);
      message = errJson.detail || message;
    } catch {
      message = errorText || message;
    }
    throw new Error(message);
  }

  return response.json();
}

export async function logoutUser(): Promise<{ status: string; message: string }> {
  const response = await fetch(`${API_BASE_URL}/auth/logout`, {
    method: "POST",
    credentials: "include",
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(errorText || "Failed to sign out");
  }

  return response.json();
}

export async function verifySession(): Promise<UserResponse> {
  const response = await fetch(`${API_BASE_URL}/auth/verify`, {
    method: "GET",
    credentials: "include",
  });

  if (!response.ok) {
    const errorText = await response.text();
    let message = "Unauthorized";
    try {
      const errJson = JSON.parse(errorText);
      message = errJson.detail || message;
    } catch {
      message = errorText || message;
    }
    throw new Error(message);
  }

  return response.json();
}

export interface UserProfile {
  username: string;
  role: string;
  avatar: string;
  display_name: string;
  email: string;
  department: string;
  employee_id: string;
  job_title: string;
  allowed_categories: string[];
  llm_access_enabled: boolean;
}

export interface ActiveSession {
  jti: string;
  device_info: string;
  ip_address: string;
  created_at: string;
  last_seen_at: string;
  expires_at: number;
  is_current: boolean;
}

export async function fetchMyProfile(): Promise<UserProfile> {
  const response = await fetch(`${API_BASE_URL}/auth/profile`, {
    method: "GET",
    credentials: "include",
  });
  if (!response.ok) throw new Error("Failed to load profile");
  return response.json();
}

export async function updateMyProfile(payload: Partial<UserProfile>): Promise<UserProfile> {
  const response = await fetch(`${API_BASE_URL}/auth/profile`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    credentials: "include",
  });
  if (!response.ok) throw new Error("Failed to save profile");
  return response.json();
}

export async function changeMyPassword(currentPassword: string, newPassword: string): Promise<void> {
  const response = await fetch(`${API_BASE_URL}/auth/change-password`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ current_password: currentPassword, new_password: newPassword }),
    credentials: "include",
  });
  if (!response.ok) {
    const errText = await response.text();
    let msg = "Failed to change password";
    try {
      msg = JSON.parse(errText).detail || msg;
    } catch { }
    throw new Error(msg);
  }
}

export async function fetchMySessions(): Promise<ActiveSession[]> {
  const response = await fetch(`${API_BASE_URL}/auth/sessions`, {
    method: "GET",
    credentials: "include",
  });
  if (!response.ok) return [];
  return response.json();
}

export async function revokeMySession(jti: string): Promise<void> {
  const response = await fetch(`${API_BASE_URL}/auth/sessions/${encodeURIComponent(jti)}`, {
    method: "DELETE",
    credentials: "include",
  });
  if (!response.ok) throw new Error("Failed to revoke session");
}

export async function revokeOtherSessions(): Promise<{ revoked_count: number }> {
  const response = await fetch(`${API_BASE_URL}/auth/sessions/revoke-others`, {
    method: "POST",
    credentials: "include",
  });
  if (!response.ok) throw new Error("Failed to revoke other sessions");
  return response.json();
}

// 2. Secured API calls carrying Credentials
export async function uploadDocument(file: File): Promise<UploadResponse> {
  const formData = new FormData();
  formData.append("file", file);

  const response = await fetch(`${API_BASE_URL}/documents/upload`, {
    method: "POST",
    body: formData,
    credentials: "include",
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(errorText || "Failed to upload document");
  }

  return response.json();
}

export async function fetchIngestionStatus(filename: string): Promise<IngestionStatus> {
  const response = await fetch(`${API_BASE_URL}/documents/status/${encodeURIComponent(filename)}`, {
    method: "GET",
    credentials: "include",
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(errorText || "Failed to retrieve document status");
  }

  return response.json();
}

export async function fetchAnalyticsStats(): Promise<AnalyticsStats> {
  const response = await fetch(`${API_BASE_URL}/analytics/stats`, {
    method: "GET",
    credentials: "include",
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(errorText || "Failed to retrieve analytics stats");
  }

  return response.json();
}

export interface QueryFilters {
  categories?: string[];
  file_types?: string[];
  filename_contains?: string;
  min_chunks?: number;
  date_from?: string;
  date_to?: string;
  match_mode?: "AND" | "OR";
}

export async function queryKnowledgeBase(
  query: string,
  sessionId?: string | null,
  topK: number = 5,
  filters?: QueryFilters
): Promise<QueryResponse> {
  const response = await fetch(`${API_BASE_URL}/query`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      query,
      top_k: topK,
      session_id: sessionId || undefined,
      filters: filters || undefined,
    }),
    credentials: "include",
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(errorText || "Failed to retrieve answer");
  }

  return response.json();
}

export async function queryKnowledgeBaseStream(
  query: string,
  sessionId: string | null,
  callbacks: {
    onMeta: (meta: { session_id?: string; sources: SourceCitation[]; suggestions: string[] }) => void;
    onToken: (token: string) => void;
    onReplace: (data: { answer: string; sources: SourceCitation[]; suggestions: string[] }) => void;
  },
  topK: number = 5,
  filters?: QueryFilters,
  signal?: AbortSignal
): Promise<void> {
  const response = await fetch(`${API_BASE_URL}/query/stream`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      query,
      top_k: topK,
      session_id: sessionId || undefined,
      filters: filters || undefined,
    }),
    credentials: "include",
    signal,
  });

  if (!response.ok || !response.body) {
    const errorText = await response.text();
    throw new Error(errorText || "Failed to stream answer");
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const parts = buffer.split("\n\n");
    buffer = parts.pop() || "";

    for (const part of parts) {
      const line = part.trim();
      if (!line.startsWith("data:")) continue;
      const jsonStr = line.slice(5).trim();
      if (!jsonStr) continue;
      try {
        const evt = JSON.parse(jsonStr);
        if (evt.type === "meta") {
          callbacks.onMeta(evt);
        } else if (evt.type === "token") {
          callbacks.onToken(evt.token || "");
        } else if (evt.type === "replace") {
          callbacks.onReplace(evt);
        }
      } catch {
        // Ignore malformed SSE chunks
      }
    }
  }
}

export async function clearChatSession(sessionId: string): Promise<{ status: string; message: string }> {
  const response = await fetch(`${API_BASE_URL}/query/session/${encodeURIComponent(sessionId)}`, {
    method: "DELETE",
    credentials: "include",
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(errorText || "Failed to clear chat session");
  }

  return response.json();
}

export async function listIndexedDocuments(filters?: QueryFilters): Promise<DocumentSummary[]> {
  const params = new URLSearchParams();
  if (filters?.filename_contains) params.set("q", filters.filename_contains);
  if (filters?.categories?.length) params.set("category", filters.categories.join(","));
  if (filters?.file_types?.length) params.set("file_type", filters.file_types.join(","));
  if (filters?.min_chunks) params.set("min_chunks", String(filters.min_chunks));
  if (filters?.date_from) params.set("date_from", filters.date_from);
  if (filters?.date_to) params.set("date_to", filters.date_to);
  if (filters?.match_mode) params.set("match_mode", filters.match_mode);

  const qs = params.toString();
  const response = await fetch(`${API_BASE_URL}/documents${qs ? `?${qs}` : ""}`, {
    method: "GET",
    credentials: "include",
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(errorText || "Failed to retrieve indexed documents");
  }

  return response.json();
}

export async function deleteIndexedDocument(filename: string): Promise<{ status: string; message: string }> {
  const response = await fetch(`${API_BASE_URL}/documents/${encodeURIComponent(filename)}`, {
    method: "DELETE",
    credentials: "include",
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(errorText || "Failed to delete indexed document");
  }

  return response.json();
}

export async function createWikiArticle(
  title: string,
  category: string,
  content: string
): Promise<{ status: string; message: string; filename: string; chunks_count: number }> {
  const response = await fetch(`${API_BASE_URL}/wiki`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      title,
      category,
      content,
    }),
    credentials: "include",
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(errorText || "Failed to create wiki article");
  }

  return response.json();
}

export interface DocumentChunk {
  id: string;
  content: string;
  page: number;
  metadata: any;
}

export async function fetchDocumentContent(filename: string): Promise<DocumentChunk[]> {
  const response = await fetch(`${API_BASE_URL}/documents/content/${encodeURIComponent(filename)}`, {
    method: "GET",
    credentials: "include",
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(errorText || "Failed to retrieve document content");
  }

  return response.json();
}

// 3. Access Control API Calls
export interface UserAccessPolicy {
  role: string;
  allowed_categories: string[];
  allowed_documents: string[];
  llm_access_enabled: boolean;
}

export interface DocumentAccessPolicy {
  allowed_roles: string[];
  allowed_users: string[];
}

export interface AccessPoliciesResponse {
  users: Record<string, UserAccessPolicy>;
  documents: Record<string, DocumentAccessPolicy>;
  valid_categories: string[];
  valid_roles: string[];
  indexed_documents: DocumentSummary[];
}

export async function fetchMyAccess(): Promise<{
  username: string;
  role: string;
  allowed_categories: string[];
  allowed_documents: string[];
  llm_access_enabled: boolean;
}> {
  const response = await fetch(`${API_BASE_URL}/access/me`, {
    method: "GET",
    credentials: "include",
  });
  if (!response.ok) {
    throw new Error("Failed to fetch user permissions");
  }
  return response.json();
}

export async function fetchAccessPolicies(): Promise<AccessPoliciesResponse> {
  const response = await fetch(`${API_BASE_URL}/access/policies`, {
    method: "GET",
    credentials: "include",
  });
  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(errorText || "Failed to fetch access policies");
  }
  return response.json();
}

export async function updateUserAccess(
  username: string,
  payload: Partial<UserAccessPolicy>
): Promise<{ status: string; username: string; policy: UserAccessPolicy }> {
  const response = await fetch(`${API_BASE_URL}/access/users/${encodeURIComponent(username)}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    credentials: "include",
  });
  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(errorText || "Failed to update user access");
  }
  return response.json();
}

export interface ChatSessionSummary {
  session_id: string;
  title: string;
  updated_at: string;
}

export async function listChatSessions(): Promise<ChatSessionSummary[]> {
  const response = await fetch(`${API_BASE_URL}/query/sessions`, {
    method: "GET",
    credentials: "include",
  });
  if (!response.ok) return [];
  return response.json();
}

export async function fetchSessionMessages(sessionId: string): Promise<any[]> {
  const response = await fetch(`${API_BASE_URL}/query/session/${encodeURIComponent(sessionId)}`, {
    method: "GET",
    credentials: "include",
  });
  if (!response.ok) return [];
  return response.json();
}

export async function createUserAccount(payload: {
  username: string;
  password: string;
  role: string;
  allowed_categories?: string[];
  llm_access_enabled?: boolean;
}): Promise<{ status: string; username: string }> {
  const response = await fetch(`${API_BASE_URL}/access/users`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    credentials: "include",
  });
  if (!response.ok) {
    const errorText = await response.text();
    let msg = errorText;
    try {
      msg = JSON.parse(errorText).detail || msg;
    } catch { }
    throw new Error(msg || "Failed to create user");
  }
  return response.json();
}

export async function deleteUserAccount(username: string): Promise<{ status: string; message: string }> {
  const response = await fetch(`${API_BASE_URL}/access/users/${encodeURIComponent(username)}`, {
    method: "DELETE",
    credentials: "include",
  });
  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(errorText || "Failed to delete user");
  }
  return response.json();
}

export async function updateDocumentAccess(
  filename: string,
  payload: Partial<DocumentAccessPolicy>
): Promise<{ status: string; filename: string; policy: DocumentAccessPolicy }> {
  const response = await fetch(`${API_BASE_URL}/access/documents/${encodeURIComponent(filename)}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    credentials: "include",
  });
  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(errorText || "Failed to update document access");
  }
  return response.json();
}
