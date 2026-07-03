import { apiFetch } from "./client";
import type { Role } from "../role-context";

/** Shape returned by POST /api/users/login and /register. */
export interface AuthResponse {
  _id: string;
  name: string;
  email: string;
  role: Role;
  matricule: string | null;
  token: string;
}

export function loginRequest(email: string, password: string): Promise<AuthResponse> {
  return apiFetch<AuthResponse>("/users/login", {
    method: "POST",
    body: { email, password },
    skipAuth: true,
  });
}

export function registerRequest(input: {
  name: string;
  email: string;
  password: string;
  matricule?: string;
}): Promise<AuthResponse> {
  return apiFetch<AuthResponse>("/users/register", {
    method: "POST",
    body: input,
    skipAuth: true,
  });
}

export function logoutRequest(): Promise<{ message: string }> {
  return apiFetch("/users/logout", { method: "POST" });
}

/** Shape of GET /api/users/profile (the full user doc minus password). */
export interface ProfileResponse {
  _id: string;
  name: string;
  email: string;
  role: Role;
  matricule: string | null;
  createdAt: string;
  updatedAt: string;
}

export function fetchProfile(): Promise<ProfileResponse> {
  return apiFetch<ProfileResponse>("/users/profile");
}

export function changePasswordRequest(currentPassword: string, newPassword: string): Promise<{ message: string }> {
  return apiFetch("/users/change-password", {
    method: "PATCH",
    body: { currentPassword, newPassword },
  });
}
