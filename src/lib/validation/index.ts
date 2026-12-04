import { z } from "zod";

export const healthResponseSchema = z.object({
  status: z.enum(["ok", "degraded"]),
  service: z.string(),
  timestamp: z.string(),
  supabaseConfigured: z.boolean(),
  firebaseConfigured: z.boolean(),
});
