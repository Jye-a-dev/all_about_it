import { z } from "zod";

const envSchema = z.object({
  NEXT_PUBLIC_API_BASE_URL: z
    .string()
    .refine(
      (val) => val.startsWith("/"),
      "NEXT_PUBLIC_API_BASE_URL must be a relative path starting with '/'"
    )
    .default("/api"),
});

export const env = envSchema.parse({
  NEXT_PUBLIC_API_BASE_URL: process.env.NEXT_PUBLIC_API_BASE_URL,
});
