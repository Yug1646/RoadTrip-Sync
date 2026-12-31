import { eq, and, ne } from "drizzle-orm";
import { db } from "../../db/index.js";
import { users } from "../../db/schema.js";
import { AppError } from "../../utils/AppError.js";
import { toUserProfileResponse, toUserResponse } from "../../dto/user.dto.js";
import type { UpdateProfileInput } from "./user.schema.js";
import { findUserById } from "./user.queries.js";

//? Save this device's Expo push token (arrival alerts reach the user here)
export const savePushToken = async (userId: number, token: string) => {
  const [updated] = await db
    .update(users)
    .set({ pushToken: token, updatedAt: new Date() })
    .where(eq(users.id, userId))
    .returning();
  if (!updated) {
    throw new AppError(404, "User not found");
  }
  return updated.pushToken;
};

//? Get user details by id
export const getUserDetailsById = async (userId: number) => {
  const user = await findUserById(userId);
  if (!user) {
    throw new AppError(404, "User not found");
  }
  return toUserProfileResponse(user);
};

//? Update user
export const updateUser = async (userId: number, data: UpdateProfileInput) => {
  const user = await findUserById(userId);
  if (!user) {
    throw new AppError(404, "User not found");
  }

  if (data.username && data.username !== user.username) {
    const [usernameClash] = await db
      .select()
      .from(users)
      .where(and(eq(users.username, data.username), ne(users.id, userId)));
    if (usernameClash) {
      throw new AppError(409, "Username already taken");
    }
  }

  if (data.email && data.email !== user.email) {
    const [emailClash] = await db
      .select()
      .from(users)
      .where(and(eq(users.email, data.email), ne(users.id, userId)));
    if (emailClash) {
      throw new AppError(409, "Email already taken");
    }
  }

  const [updated] = await db
    .update(users)
    .set({ ...data, updatedAt: new Date() })
    .where(eq(users.id, userId))
    .returning();

  return toUserResponse(updated);
};
