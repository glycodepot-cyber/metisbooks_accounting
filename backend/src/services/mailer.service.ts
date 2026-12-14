import pino from "pino";
import { env } from "../config/env.js";
import { votelClient } from "../integrations/votel/votel.client.js";
import { apiKeyService } from "./api-key.service.js";

const logger = pino({ name: "mailer-service", level: env.LOG_LEVEL });

export interface InternalMailAttachment {
  filename: string;
  content: string;
  contentType: string;
}

export interface InternalMailInput {
  to: string;
  subject: string;
  body: string;
  from?: string;
  cc?: string;
  bcc?: string;
  attachments?: InternalMailAttachment[];
  tenantId?: string;
}

async function resolveVotelApiKey(tenantId?: string): Promise<string | null> {
  if (env.VOTEL_AGENCY_API_KEY?.trim()) {
    return env.VOTEL_AGENCY_API_KEY.trim();
  }
  if (tenantId) {
    try {
      return await apiKeyService.getValidApiKey(tenantId);
    } catch {
      return null;
    }
  }
  return null;
}

/**
 * Internal application mailer powered by Votel as the email provider.
 * Uses VOTEL_AGENCY_API_KEY (for system-wide user emails like signup/alerts)
 * or falls back to the tenant's connected Votel API key when tenantId is provided.
 */
export const mailerService = {
  async sendMail(input: InternalMailInput): Promise<{ sent: boolean; provider: "votel"; error?: string }> {
    const apiKey = await resolveVotelApiKey(input.tenantId);
    if (!apiKey) {
      logger.warn(
        { to: input.to, subject: input.subject },
        "Internal email skipped: VOTEL_AGENCY_API_KEY (or tenant Votel API key) is not configured"
      );
      return {
        sent: false,
        provider: "votel",
        error: "VOTEL_AGENCY_API_KEY is not configured",
      };
    }

    try {
      await votelClient.sendEmail(apiKey, {
        to: input.to,
        subject: input.subject,
        body: input.body,
        from: input.from || env.MAIL_FROM,
        cc: input.cc,
        bcc: input.bcc,
        attachments: input.attachments,
      });
      logger.info({ to: input.to, subject: input.subject }, "Internal email sent via Votel");
      return { sent: true, provider: "votel" };
    } catch (err: any) {
      logger.error(
        { to: input.to, subject: input.subject, err: err?.message },
        "Failed to send internal email via Votel"
      );
      return { sent: false, provider: "votel", error: err?.message || "Failed to send email" };
    }
  },

  async sendWelcomeEmail(params: {
    to: string;
    fullName: string;
    organizationName: string;
    tenantId?: string;
  }) {
    return this.sendMail({
      to: params.to,
      tenantId: params.tenantId,
      subject: `Welcome to MetisSuite, ${params.fullName}!`,
      body: [
        `Hi ${params.fullName},`,
        "",
        `Your organization "${params.organizationName}" is now ready on MetisSuite ERP.`,
        `Sign in anytime at: ${env.DASHBOARD_BASE_URL}`,
        "",
        "Best regards,",
        "The MetisSuite Team",
      ].join("\n"),
    });
  },

  async sendSecurityAlert(params: {
    to: string;
    fullName: string;
    title: string;
    details: string;
    tenantId?: string;
  }) {
    return this.sendMail({
      to: params.to,
      tenantId: params.tenantId,
      subject: `MetisSuite Security Notice: ${params.title}`,
      body: [
        `Hi ${params.fullName},`,
        "",
        params.details,
        "",
        `If you did not perform this action, please review your settings at ${env.DASHBOARD_BASE_URL}/settings.`,
        "",
        "MetisSuite Security",
      ].join("\n"),
    });
  },
};
