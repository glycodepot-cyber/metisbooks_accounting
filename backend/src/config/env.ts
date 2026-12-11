import { z } from "zod";
import dotenv from "dotenv";

dotenv.config();

// Build DATABASE_URL from AWS RDS DB_* variables when provided
if (process.env.DB_HOST && process.env.DB_USERNAME && process.env.DB_PASSWORD && process.env.DB_DATABASE) {
  const user = encodeURIComponent(process.env.DB_USERNAME);
  const pass = encodeURIComponent(process.env.DB_PASSWORD);
  const host = process.env.DB_HOST;
  const port = process.env.DB_PORT || "5432";
  const db = encodeURIComponent(process.env.DB_DATABASE);
  const ssl = process.env.DB_SSL === "true" ? "?sslmode=require" : "";
  process.env.DATABASE_URL = `postgresql://${user}:${pass}@${host}:${port}/${db}${ssl}`;
}

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().default(4000),
  APP_BASE_URL: z.string().url(),
  DASHBOARD_BASE_URL: z.string().url(),

  DATABASE_URL: z.string().min(1),
  DB_HOST: z.string().optional(),
  DB_PORT: z.coerce.number().optional(),
  DB_USERNAME: z.string().optional(),
  DB_PASSWORD: z.string().optional(),
  DB_DATABASE: z.string().optional(),
  DB_SSL: z.string().optional(),

  

  VOTEL_API_BASE_URL: z.string().url().default("https://app.votel.ai"),
  VOTEL_AGENCY_API_KEY: z.string().optional().default(""),
  MAIL_FROM: z.string().optional().default("support@metissuiteai.app"),
  VOTEL_SUBACCOUNT_ENDPOINT: z.string().optional().default("/api/subaccounts"),
  VOTEL_POLL_INTERVAL_MS: z.coerce.number().default(60000),

  TOKEN_ENCRYPTION_KEY: z.string().min(1),
  SESSION_SECRET: z.string().min(32).default("MU3XD/ZRNbkzv2+t4AquIYDz0AEi8zkzjx417U0wRrN/fvn90ZVvkzfvZmwvvv2j"),

  LOG_LEVEL: z.enum(["trace", "debug", "info", "warn", "error", "fatal"]).default("info"),

  // Set to "true" on staging/demo servers to allow the "test" Bearer token bypass
  // even when NODE_ENV=production. Never set this on a real production system.
  ALLOW_DEV_AUTH: z.string().optional().default("false"),

  // Google Drive Integration Configuration (Optional)
  GOOGLE_DRIVE_CLIENT_ID: z.string().optional().default(process.env.GOOGLE_CLIENT_ID || ""),
  GOOGLE_DRIVE_CLIENT_SECRET: z.string().optional().default(process.env.GOOGLE_CLIENT_SECRET || ""),
  GOOGLE_DRIVE_REDIRECT_URI: z.string().optional().default(process.env.GOOGLE_REDIRECT_URI || ""),
  GOOGLE_DRIVE_FOLDER_ID: z.string().optional().default(process.env.GOOGLE_FOLDER_ID || ""),

  // OpenAI Configuration
  OPENAI_API_KEY: z.string().optional().default(""),
  OPENAI_MODEL: z.string().optional().default("gpt-4o"),

  // Phase 5: MetisSuite -> Votel Financial Document Sync Safety Flags
  // Disabled by default and locked to dry-run mode to protect live production Votel CRM.
  VOTEL_FINANCIAL_SYNC_ENABLED: z.string().optional().default("false"),
  VOTEL_FINANCIAL_SYNC_DRY_RUN: z.string().optional().default("true"),
  VOTEL_FINANCIAL_SYNC_MAX_ATTEMPTS: z.coerce.number().int().min(1).max(10).default(5),

  // Remote MCP Server (Claude Custom Connector) Configuration
  MCP_PUBLIC_BASE_URL: z.string().url().optional().default("https://api.metissuiteai.app"),
  MCP_ALLOWED_REDIRECT_ORIGINS: z
    .string()
    .optional()
    .default("https://claude.ai,https://claude.com,https://app.claude.ai,http://localhost,http://127.0.0.1"),
  MCP_ACCESS_TOKEN_TTL_SECONDS: z.coerce.number().int().min(300).max(86400).default(3600),
  MCP_REFRESH_TOKEN_TTL_SECONDS: z.coerce.number().int().min(3600).max(7776000).default(2592000),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  const issues = parsed.error.issues.map((i) => `  ${i.path.join(".")}: ${i.message}`).join("\n");
  console.error(`Invalid environment configuration:\n${issues}`);
  process.exit(1);
}

export const env = parsed.data;
export type Env = typeof env;
