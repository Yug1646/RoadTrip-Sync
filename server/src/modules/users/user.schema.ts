import { z } from "zod";

export const updateProfileSchema = z
  .object({
    username: z
      .string()
      .transform((v) => v.trim().replace(/\s+/g, " "))
      .pipe(
        z
          .string()
          .min(3)
          .max(50)
          .regex(
            /^[A-Za-z]+( [A-Za-z]+)*$/,
            "Username can only contain letters and single spaces",
          ),
      )
      .optional(),
    email: z.email().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field is required",
  });

export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;

//? Expo push token from the app (arrival alerts)
export const savePushTokenSchema = z.object({
  token: z.string().min(10).max(255),
});

export type SavePushTokenInput = z.infer<typeof savePushTokenSchema>;
