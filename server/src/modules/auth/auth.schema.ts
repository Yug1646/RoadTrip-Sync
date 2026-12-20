import { z } from "zod";

export const registerSchema = z.object({
  email: z.email().transform((v) => v.toLowerCase()),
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
    ),
  password: z.string().min(8),
});

export const loginSchema = z.object({
  email: z.email().transform((v) => v.toLowerCase()),
  password: z.string().min(1),
});
