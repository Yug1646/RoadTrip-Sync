import { Router } from "express";
import {
  getCurrentUserProfile,
  saveCurrentUserPushToken,
  updateCurrentUserProfile,
} from "./user.controller.js";
import { authMiddleware } from "../../middleware/auth.js";

const router = Router();

// TODO: Get User details
router.get("/me", authMiddleware, getCurrentUserProfile);

// TODO: Update User details
router.patch("/me", authMiddleware, updateCurrentUserProfile);

//? Register this device's Expo push token (arrival alerts)
router.post("/me/push-token", authMiddleware, saveCurrentUserPushToken);

export default router;
