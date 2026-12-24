import "dotenv/config";
import { z } from "zod";
import { parseKeys } from "../modules/at/keys";

const schema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    PORT: z.coerce.number().default(4000),
    DATABASE_URL: z.string().min(1),
    DIRECT_URL: z.string().min(1),
    // "queue": the worker process runs background jobs. "inline": the API runs them itself.
    JOBS_MODE: z.enum(["queue", "inline"]).default("queue"),
    WEB_ORIGIN: z.string().url().default("http://localhost:3000"),
        // How many proxies sit in front of the API. 1 locally; set on the host. 0 trusts no proxy headers.
    TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(5).default(1),
    CSRF_SECRET: z.string().min(32, "CSRF_SECRET must be at least 32 characters"),
    // Shared with the website. Set it wherever the API has a public address.
    API_ACCESS_KEY: z.string().min(32, "API_ACCESS_KEY must be at least 32 characters").optional(),
    GOOGLE_CLIENT_ID: z.string().optional(),
    GOOGLE_CLIENT_SECRET: z.string().optional(),
    EMAIL_PROVIDER: z.enum(["console", "resend"]).default("console"),
    EMAIL_FROM: z.string().default("Accessible Learning <onboarding@resend.dev>"),
    RESEND_API_KEY: z.string().optional(),
    CLOUDINARY_CLOUD_NAME: z.string().min(1).optional(),
    CLOUDINARY_API_KEY: z.string().min(1).optional(),
    CLOUDINARY_API_SECRET: z.string().min(1).optional(),
    // Assistive-technology opt-in. Off unless the value is exactly "true".
    AT_OPT_IN_ENABLED: z
      .enum(["true", "false"])
      .default("false")
      .transform((v) => v === "true"),
    AT_ENCRYPTION_KEYS: z.string().optional(),
  })
  .superRefine((v, ctx) => {
    if (!v.AT_OPT_IN_ENABLED) return;
    try {
      if (parseKeys(v.AT_ENCRYPTION_KEYS).length === 0) {
        throw new Error("AT_ENCRYPTION_KEYS is required when AT_OPT_IN_ENABLED is true.");
      }
    } catch (e) {
      ctx.addIssue({ code: "custom", path: ["AT_ENCRYPTION_KEYS"], message: (e as Error).message });
    }
  });

export const env = schema.parse(process.env);