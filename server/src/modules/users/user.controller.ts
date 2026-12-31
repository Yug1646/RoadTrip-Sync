import { Request, Response } from "express";
import {
  getUserDetailsById,
  savePushToken,
  updateUser,
} from "./user.service.js";
import { savePushTokenSchema, updateProfileSchema } from "./user.schema.js";

//? Get user profile
export const getCurrentUserProfile = async (req: Request, res: Response) => {
  const result = await getUserDetailsById(req.user!.userId);
  return res.status(200).json(result);
};

//? Update current user profile
export const updateCurrentUserProfile = async (req: Request, res: Response) => {
  const data = updateProfileSchema.parse(req.body);
  const user = await updateUser(req.user!.userId, data);
  res.status(200).json(user);
};

//? Register this device's Expo push token
export const saveCurrentUserPushToken = async (req: Request, res: Response) => {
  const { token } = savePushTokenSchema.parse(req.body);
  const pushToken = await savePushToken(req.user!.userId, token);
  res.status(200).json({ pushToken });
};
