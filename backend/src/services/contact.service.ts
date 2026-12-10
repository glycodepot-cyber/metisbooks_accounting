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

  async listContacts(
    tenantId: string,
    params?: { updatedAfter?: string; limit?: number; page?: number; syncAll?: boolean }
  ) {
    // 1. Fetch live contacts from remote CRM across all pages and batch-upsert to DB
    try {
      const apiKey = await apiKeyService.getValidApiKey(tenantId);
      logger.info({ tenantId }, "Fetching & syncing contacts from CRM to DB");

      const pageSize = 100;
      const maxPages = 200; // Supports up to 20,000 contacts per sub-account
      const seenIds = new Set<string>();
      let currentPage = params?.page || 1;
      let hasMore = true;

      while (hasMore && currentPage <= maxPages) {
        const remoteContacts = await votelClient.listContacts(apiKey, {
          updatedAfter: params?.updatedAfter,
          limit: pageSize,
          page: currentPage,
        });

        if (!Array.isArray(remoteContacts) || remoteContacts.length === 0) {
          hasMore = false;
          break;
        }

        // Guard against upstream APIs that ignore `page` and return the same records repeatedly
        const newContacts = remoteContacts.filter((c: any) => {
          const key = c.id ? String(c.id) : `${c.email || ""}:${c.phone || ""}`;
          if (seenIds.has(key)) return false;
          seenIds.add(key);
          return true;
        });

        if (newContacts.length === 0) {
          hasMore = false;
          break;
        }

        // Batch upsert in chunks of 50 inside a transaction for high throughput (9K+ contacts)
        const withExtId = newContacts.filter((c: any) => Boolean(c.id));
        const withoutExtId = newContacts.filter((c: any) => !c.id);

        for (let i = 0; i < withExtId.length; i += 50) {
          const chunk = withExtId.slice(i, i + 50);
          await prisma.$transaction(
            chunk.map((c: any) => {
              const extId = String(c.id);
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

              return prisma.contactRecord.upsert({
                where: {
                  tenantId_externalId: {
                    tenantId,
                    externalId: extId,
                  },
                },
                update: { firstName, lastName, email, phone, source, notes, tags },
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
            })
          );
        }

        for (const c of withoutExtId as any[]) {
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

          const existing = email
            ? await prisma.contactRecord.findFirst({ where: { tenantId, email } })
            : null;
          if (!existing) {
            await prisma.contactRecord.create({
              data: { tenantId, firstName, lastName, email, phone, source, notes, tags },
            });
          }
        }

        if (remoteContacts.length < pageSize) {
          hasMore = false;
        } else {
          currentPage++;
        }
      }

      logger.info({ tenantId, syncedCount: seenIds.size }, "Completed paginated CRM contact sync");
    } catch (err: any) {
      logger.warn({ tenantId, err: err.message }, "Live contacts sync failed, returning DB contacts");
    }

    // 2. Always read back from PostgreSQL contacts table scoped by tenantId
    try {
      const rows = await prisma.contactRecord.findMany({
        where: { tenantId },
        orderBy: { createdAt: "desc" },
        take: params?.limit || 10000,
      });
      return rows.map(mapRowToContact);
    } catch (dbErr: any) {
      logger.warn({ tenantId, dbErr: dbErr.message }, "Failed to read contacts from DB");
      return [];
    }
  },
};
