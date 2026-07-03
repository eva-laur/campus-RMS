/**
 * Thin fetch wrapper for talking to the Campus MRS Express backend.
 * Every module under src/lib/api/* builds on this instead of calling
 * fetch() directly, so token handling and error shape stay consistent.
 */

const API_BASE_URL = import.meta.env.VITE_API_URL ?? "http://localhost:5000/api";

const TOKEN_KEY = "crms-token";

export function getToken(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string | null) {
  if (typeof window === "undefined") return;
  if (token) window.localStorage.setItem(TOKEN_KEY, token);
  else window.localStorage.removeItem(TOKEN_KEY);
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

interface RequestOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  /** Skip attaching the Authorization header (login/register only). */
  skipAuth?: boolean;
  /** Override the base URL parsing for non-JSON responses (file downloads). */
  rawResponse?: boolean;
}

export async function apiFetchForm<T = unknown>(path: string, formData: FormData, method: "POST" | "PUT" = "POST"): Promise<T> {
  const headers: Record<string, string> = {};
  const token = getToken();
  if (token) headers["Authorization"] = `Bearer ${token}`;
  // Deliberately no Content-Type header — the browser sets the multipart
  // boundary itself; setting it manually breaks the upload.

  const response = await fetch(`${API_BASE_URL}${path}`, { method, headers, body: formData });
  const text = await response.text();
  const data = text ? JSON.parse(text) : null;
  if (!response.ok) {
    const message = (data && (data.message as string)) || `Request failed (${response.status})`;
    throw new ApiError(message, response.status);
  }
  return data as T;
}
export async function apiFetch<T = unknown>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = "GET", body, skipAuth = false, rawResponse = false } = options;

  const headers: Record<string, string> = {};
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (!skipAuth) {
    const token = getToken();
    if (token) headers["Authorization"] = `Bearer ${token}`;
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  if (rawResponse) {
    if (!response.ok) throw new ApiError(`Request failed (${response.status})`, response.status);
    return response as unknown as T;
  }

  // 204 No Content / empty bodies
  const text = await response.text();
  const data = text ? JSON.parse(text) : null;

  if (!response.ok) {
    const message = (data && (data.message as string)) || `Request failed (${response.status})`;
    throw new ApiError(message, response.status);
  }

  return data as T;
}
