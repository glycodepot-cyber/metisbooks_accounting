import { env } from "../config/env.js";
import { apiKeyService } from "./api-key.service.js";
import { votelClient } from "../integrations/votel/votel.client.js";
import { ContactCreateInput } from "../schemas/contact.schema.js";
import { prisma } from "../lib/prisma.js";
import pino from "pino";

const logger = pino({ name: "contact-service", level: env.LOG_LEVEL });

function mapRowToContact(row: any) {
  return {
    id: row.externalId || row.id,
    dbId: row.id,
    firstName: row.firstName || "Contact",
    lastName: row.lastName || "",
    email: row.email || "",
    phone: row.phone || "",
    source: row.source || "Phone Call",
    notes: row.notes || "",
    tags: Array.isArray(row.tags) ? row.tags : [],
    createdAt: row.createdAt instanceof Date ? row.createdAt.toISOString() : row.createdAt,
    updatedAt: row.updatedAt instanceof Date ? row.updatedAt.toISOString() : row.updatedAt,
  };
}

export const contactService = {
  async createEnquiry(input: ContactCreateInput & { tenantId: string }) {
    const { tenantId, ...contactData } = input;
    let externalId: string | null = null;

    try {
      const apiKey = await apiKeyService.getValidApiKey(tenantId);
      logger.info({ tenantId }, "Creating contact in Votel");
      const remote = await votelClient.createContact(apiKey, contactData);
      externalId = (remote as any)?.id ? String((remote as any).id) : null;
    } catch (err: any) {
      logger.warn({ tenantId, err: err.message }, "Remote contact create skipped, saving locally to DB");
    }

    const saved = await prisma.contactRecord.create({
      data: {
        tenantId,
        externalId,
        firstName: contactData.firstName || "Contact",
        lastName: contactData.lastName || "",
        email: contactData.email || "",
        phone: contactData.phone || "",
        source: contactData.source || "Phone Call",
        notes: String((contactData as any).notes || ""),
        tags: Array.isArray(contactData.tags) ? contactData.tags : [],
      },
    });

    return mapRowToContact(saved);
  },

  async listContacts(tenantId: string, params?: { updatedAfter?: string; limit?: number; page?: number }) {
    // 1. Try fetching live contacts from remote CRM and persist/upsert them to DB
    try {
      const apiKey = await apiKeyService.getValidApiKey(tenantId);
      logger.info({ tenantId }, "Fetching & syncing contacts to DB");
      const remoteContacts = await votelClient.listContacts(apiKey, params);

      if (Array.isArray(remoteContacts) && remoteContacts.length > 0) {
        for (const c of remoteContacts as any[]) {
          const extId = c.id ? String(c.id) : null;
          const firstName = c.firstName || c.first_name || (c.name ? String(c.name).split(" ")[0] : "Contact");
          const lastName =
            c.lastName ||
            c.last_name ||
            (c.name ? String(c.name).split(" ").slice(1).join(" ") : "");
          const email = c.email || "";
          const phone = c.phone || c.phoneNumber || "";
          const source = c.source || "CRM Sync";
          const notes = c.notes || "";
          const tags = Array.isArray(c.tags) ? c.tags.map(String) : [];

          if (extId) {
            await prisma.contactRecord.upsert({
              where: {
                tenantId_externalId: {
                  tenantId,
                  externalId: extId,
                },
              },
              update: {
                firstName,
                lastName,
                email,
                phone,
                source,
                notes,
                tags,
              },
              create: {
                tenantId,
                externalId: extId,
                firstName,
                lastName,
                email,
                phone,
                source,
                notes,
                tags,
              },
            });
          } else {
            // Deduplicate by email/phone if no externalId
            const existing = email
              ? await prisma.contactRecord.findFirst({ where: { tenantId, email } })
              : null;
            if (!existing) {
              await prisma.contactRecord.create({
                data: {
                  tenantId,
                  firstName,
                  lastName,
                  email,
                  phone,
                  source,
                  notes,
                  tags,
                },
              });
            }
          }
        }
      }
    } catch (err: any) {
      logger.warn({ tenantId, err: err.message }, "Live contacts sync failed, returning DB contacts");
    }

    // 2. Always read back from PostgreSQL contacts table scoped by tenantId
    try {
      const rows = await prisma.contactRecord.findMany({
        where: { tenantId },
        orderBy: { createdAt: "desc" },
        take: params?.limit || 200,
      });
      return rows.map(mapRowToContact);
    } catch (dbErr: any) {
      logger.warn({ tenantId, dbErr: dbErr.message }, "Failed to read contacts from DB");
      return [];
    }
  },
};
