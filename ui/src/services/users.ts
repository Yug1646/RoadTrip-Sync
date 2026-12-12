//? Services
import { apiFetch } from "./api";

//? Types
import type { UpdateProfilePayload, UserProfile } from "@/types/user";

export async function getCurrentUser(): Promise<UserProfile> {
  return apiFetch<UserProfile>("/api/users/me");
}

export async function updateCurrentUser(
  payload: UpdateProfilePayload,
): Promise<UserProfile> {
  return apiFetch<UserProfile>("/api/users/me", {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}
