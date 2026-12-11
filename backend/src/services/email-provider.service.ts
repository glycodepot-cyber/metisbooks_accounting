import pino from "pino";
import { z } from "zod";
import { env } from "../config/env.js";
import { prisma } from "../lib/prisma.js";
import { AppError } from "../middleware/error.middleware.js";
import { apiKeyService } from "./api-key.service.js";
import { votelService } from "./votel.service.js";

const logger = pino({ name: "email-provider-service", level: env.LOG_LEVEL });

const SETTING_KEY = "votel_email_provider";

export const emailProviderConfigSchema = z.object({
  enabled: z.boolean().default(true),
  fromName: z.string().trim().max(120).default("MetisSuite"),
  fromEmail: z.string().trim().email("Valid sender email is required").or(z.literal("")).default(""),
  replyTo: z.string().trim().email("Valid reply-to email is required").or(z.literal("")).default(""),
  defaultCc: z.string().trim().max(255).default(""),
  defaultBcc: z.string().trim().max(255).default(""),
  signature: z.string().max(1000).default(""),
});

export const sendProviderEmailSchema = z.object({
  to: z.string().trim().email("Valid recipient email is required"),
  subject: z.string().trim().min(1, "Subject is required").max(255),
  body: z.string().min(1, "Email body is required").max(20000),
  from: z.string().trim().optional(),
  cc: z.string().trim().optional(),
  bcc: z.string().trim().optional(),
});

export interface VotelEmailProviderConfig {
  provider: "votel";
  enabled: boolean;
  fromName: string;
  fromEmail: string;
  replyTo: string;
  defaultCc: string;
  defaultBcc: string;
  signature: string;
  lastTestedAt: string | null;
  lastTestStatus: "success" | "failed" | null;
  updatedAt: string;
}

const DEFAULT_CONFIG: VotelEmailProviderConfig = {
  provider: "votel",
  enabled: false,
  fromName: "MetisSuite",
  fromEmail: "",
  replyTo: "",
  defaultCc: "",
  defaultBcc: "",
  signature: "",
  lastTestedAt: null,
  lastTestStatus: null,
  updatedAt: new Date().toISOString(),
};

const memoryConfigStore = new Map<string, VotelEmailProviderConfig>();

async function isVotelConnected(tenantId: string): Promise<boolean> {
  try {
    await apiKeyService.getValidApiKey(tenantId);
    return true;
  } catch {
    return false;
  }
}

async function readConfig(tenantId: string): Promise<VotelEmailProviderConfig> {
  try {
    const installation = await prisma.installation.findUnique({
      where: { tenantId },
      select: { id: true },
    });
    if (installation) {
      const setting = await prisma.integrationSetting.findUnique({
        where: {
          installationId_settingKey: {
            installationId: installation.id,
            settingKey: SETTING_KEY,
          },
        },
      });
      if (setting?.value && typeof setting.value === "object") {
        return { ...DEFAULT_CONFIG, ...(setting.value as Partial<VotelEmailProviderConfig>), provider: "votel" };
      }
    }
  } catch (err: any) {
    logger.warn({ err: err.message, tenantId }, "Prisma readConfig fallback to memory store");
  }

  return memoryConfigStore.get(tenantId) || { ...DEFAULT_CONFIG };
}

async function writeConfig(
  tenantId: string,
  config: VotelEmailProviderConfig
): Promise<VotelEmailProviderConfig> {
  memoryConfigStore.set(tenantId, config);

  try {
    const installation = await prisma.installation.findUnique({
      where: { tenantId },
      select: { id: true },
    });
    if (installation) {
      await prisma.integrationSetting.upsert({
        where: {
          installationId_settingKey: {
            installationId: installation.id,
            settingKey: SETTING_KEY,
          },
        },
        update: { value: config as any },
        create: {
          installationId: installation.id,
          settingKey: SETTING_KEY,
          value: config as any,
        },
      });
    }
  } catch (err: any) {
    logger.warn({ err: err.message, tenantId }, "Prisma writeConfig fallback to memory store");
  }

  return config;
}

export const emailProviderService = {
  async getStatus(tenantId: string) {
    const [config, votelConnected] = await Promise.all([
      readConfig(tenantId),
      isVotelConnected(tenantId),
    ]);

    return {
      provider: "votel" as const,
      votelConnected,
      ready: votelConnected && config.enabled,
      config,
    };
  },

  async saveConfig(tenantId: string, rawInput: unknown) {
    const parsed = emailProviderConfigSchema.parse(rawInput);
    const existing = await readConfig(tenantId);
    const updated: VotelEmailProviderConfig = {
      ...existing,
      ...parsed,
      provider: "votel",
      updatedAt: new Date().toISOString(),
    };
    await writeConfig(tenantId, updated);
    const votelConnected = await isVotelConnected(tenantId);
    return {
      saved: true,
      votelConnected,
      ready: votelConnected && updated.enabled,
      config: updated,
    };
  },

  async sendEmail(tenantId: string, rawInput: unknown) {
    const input = sendProviderEmailSchema.parse(rawInput);
    const config = await readConfig(tenantId);

    if (!config.enabled) {
      throw new AppError(
        400,
        "Votel Email Provider is disabled. Enable it in Settings → Email Provider (Votel).",
        "EMAIL_PROVIDER_DISABLED"
      );
    }

    const fromHeader =
      input.from ||
      (config.fromEmail
        ? config.fromName
          ? `${config.fromName} <${config.fromEmail}>`
          : config.fromEmail
        : undefined);

    const finalBody = config.signature
      ? `${input.body}\n\n--\n${config.signature}`
      : input.body;

    const result = await votelService.sendEmail(tenantId, {
      to: input.to,
      subject: input.subject,
      body: finalBody,
      from: fromHeader,
      cc: input.cc || config.defaultCc || undefined,
      bcc: input.bcc || config.defaultBcc || undefined,
    });

    return {
      sent: true,
      provider: "votel",
      to: input.to,
      subject: input.subject,
      result,
    };
  },

  async sendTestEmail(tenantId: string, to: string) {
    const recipient = z.string().trim().email("Valid test recipient email is required").parse(to);
    const config = await readConfig(tenantId);

    try {
      const fromHeader = config.fromEmail
        ? config.fromName
          ? `${config.fromName} <${config.fromEmail}>`
          : config.fromEmail
        : undefined;

      const result = await votelService.sendEmail(tenantId, {
        to: recipient,
        subject: "MetisSuite — Votel Email Provider Test",
        body: `This is a test email from MetisSuite ERP via Votel Email Provider.\n\nSent at: ${new Date().toISOString()}`,
        from: fromHeader,
      });

      const updated: VotelEmailProviderConfig = {
        ...config,
        lastTestedAt: new Date().toISOString(),
        lastTestStatus: "success",
        updatedAt: new Date().toISOString(),
      };
      await writeConfig(tenantId, updated);

      return { sent: true, to: recipient, config: updated, result };
    } catch (err) {
      const updated: VotelEmailProviderConfig = {
        ...config,
        lastTestedAt: new Date().toISOString(),
        lastTestStatus: "failed",
        updatedAt: new Date().toISOString(),
      };
      await writeConfig(tenantId, updated);
      throw err;
    }
  },
};
