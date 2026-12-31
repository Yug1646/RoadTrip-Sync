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

//? Register this device's Expo push token (arrival alerts reach the user here)
export async function savePushToken(token: string): Promise<void> {
  await apiFetch("/api/users/me/push-token", {
    method: "POST",
    body: JSON.stringify({ token }),
  });
}
