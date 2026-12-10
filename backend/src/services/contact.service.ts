import { env } from "../config/env.js";
import { apiKeyService } from "./api-key.service.js";
import { votelClient } from "../integrations/votel/votel.client.js";
import { ContactCreateInput } from "../schemas/contact.schema.js";
import { prisma } from "../lib/prisma.js";
import pino from "pino";

const logger = pino({ name: "contact-service", level: env.LOG_LEVEL });

interface TenantSyncState {
  inProgress: boolean;
  lastSyncedAt: Date | null;
  lastSyncedCount: number;
  lastError: string | null;
}

const tenantSyncStates = new Map<string, TenantSyncState>();

function getSyncState(tenantId: string): TenantSyncState {
  let state = tenantSyncStates.get(tenantId);
  if (!state) {
    state = {
      inProgress: false,
      lastSyncedAt: null,
      lastSyncedCount: 0,
      lastError: null,
    };
    tenantSyncStates.set(tenantId, state);
  }
  return state;
}

function normalizeRemoteContact(c: any) {
  const firstName = c.firstName || c.first_name || (c.name ? String(c.name).split(" ")[0] : "Contact");
  const lastName =
    c.lastName ||
    c.last_name ||
    (c.name ? String(c.name).split(" ").slice(1).join(" ") : "");
  return {
    externalId: c.id ? String(c.id) : null,
    firstName,
    lastName,
    email: c.email || "",
    phone: c.phone || c.phoneNumber || "",
    source: c.source || "CRM Sync",
    notes: c.notes || "",
    tags: Array.isArray(c.tags) ? c.tags.map(String) : [],
  };
}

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

  getSyncStatus(tenantId: string) {
    const state = getSyncState(tenantId);
    return {
      inProgress: state.inProgress,
      lastSyncedAt: state.lastSyncedAt ? state.lastSyncedAt.toISOString() : null,
      lastSyncedCount: state.lastSyncedCount,
      lastError: state.lastError,
    };
  },

  async syncContactsFromCrm(
    tenantId: string,
    options?: { forceFullSync?: boolean; updatedAfter?: string; maxPages?: number }
  ): Promise<{ syncedCount: number; incremental: boolean; skipped?: boolean; reason?: string }> {
    const state = getSyncState(tenantId);
    if (state.inProgress) {
      return {
        syncedCount: 0,
        incremental: true,
        skipped: true,
        reason: "Sync already in progress",
      };
    }

    state.inProgress = true;
    state.lastError = null;

    try {
      const apiKey = await apiKeyService.getValidApiKey(tenantId);

      // Determine incremental cursor unless forceFullSync is requested
      let updatedAfter = options?.updatedAfter;
      if (!updatedAfter && !options?.forceFullSync) {
        if (state.lastSyncedAt) {
          updatedAfter = state.lastSyncedAt.toISOString();
        } else {
          const latest = await prisma.contactRecord.findFirst({
            where: { tenantId, externalId: { not: null } },
            orderBy: { updatedAt: "desc" },
            select: { updatedAt: true },
          });
          if (latest?.updatedAt) {
            // Subtract 2 minutes buffer for clock skew / in-flight updates
            updatedAfter = new Date(latest.updatedAt.getTime() - 2 * 60 * 1000).toISOString();
          }
        }
      }

      const isIncremental = Boolean(updatedAfter);
      const syncStartedAt = new Date();
      logger.info({ tenantId, isIncremental, updatedAfter }, "Starting CRM contact sync");

      const pageSize = 100;
      const maxPages = options?.maxPages ?? 200; // Supports up to 20,000 contacts
      const seenIds = new Set<string>();
      let currentPage = 1;
      let hasMore = true;

      while (hasMore && currentPage <= maxPages) {
        const remoteContacts = await votelClient.listContacts(apiKey, {
          updatedAfter,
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

        const normalized = newContacts.map(normalizeRemoteContact);
        const withExtId = normalized.filter((c) => Boolean(c.externalId));
        const withoutExtId = normalized.filter((c) => !c.externalId);

        // Batch upsert in chunks of 100 inside a transaction
        for (let i = 0; i < withExtId.length; i += 100) {
          const chunk = withExtId.slice(i, i + 100);
          await prisma.$transaction(
            chunk.map((c) =>
              prisma.contactRecord.upsert({
                where: {
                  tenantId_externalId: {
                    tenantId,
                    externalId: c.externalId!,
                  },
                },
                update: {
                  firstName: c.firstName,
                  lastName: c.lastName,
                  email: c.email,
                  phone: c.phone,
                  source: c.source,
                  notes: c.notes,
                  tags: c.tags,
                },
                create: {
                  tenantId,
                  externalId: c.externalId!,
                  firstName: c.firstName,
                  lastName: c.lastName,
                  email: c.email,
                  phone: c.phone,
                  source: c.source,
                  notes: c.notes,
                  tags: c.tags,
                },
              })
            )
          );
        }

        if (withoutExtId.length > 0) {
          const emails = withoutExtId.map((c) => c.email).filter(Boolean);
          const existingRows = emails.length
            ? await prisma.contactRecord.findMany({
                where: { tenantId, email: { in: emails } },
                select: { email: true },
              })
            : [];
          const existingEmails = new Set(existingRows.map((r) => r.email));
          const toCreate = withoutExtId.filter((c) => !c.email || !existingEmails.has(c.email));
          if (toCreate.length > 0) {
            await prisma.contactRecord.createMany({
              data: toCreate.map((c) => ({
                tenantId,
                firstName: c.firstName,
                lastName: c.lastName,
                email: c.email,
                phone: c.phone,
                source: c.source,
                notes: c.notes,
                tags: c.tags,
              })),
              skipDuplicates: true,
            });
          }
        }

        if (remoteContacts.length < pageSize) {
          hasMore = false;
        } else {
          currentPage++;
        }
      }

      state.lastSyncedAt = syncStartedAt;
      state.lastSyncedCount = seenIds.size;
      logger.info({ tenantId, syncedCount: seenIds.size, isIncremental }, "Completed CRM contact sync");
      return { syncedCount: seenIds.size, incremental: isIncremental };
    } catch (err: any) {
      state.lastError = err?.message || "Sync failed";
      logger.warn({ tenantId, err: err?.message }, "CRM contact sync failed");
      throw err;
    } finally {
      state.inProgress = false;
    }
  },

  triggerBackgroundSync(tenantId: string, options?: { forceFullSync?: boolean }) {
    const state = getSyncState(tenantId);
    if (state.inProgress) return false;
    // Fire and forget — errors are logged and captured in state.lastError
    void this.syncContactsFromCrm(tenantId, options).catch(() => {});
    return true;
  },

  async listContacts(
    tenantId: string,
    params?: { updatedAfter?: string; limit?: number; page?: number; sync?: boolean; forceFullSync?: boolean }
  ) {
    // Only trigger a background sync if explicitly requested via params.sync
    if (params?.sync) {
      this.triggerBackgroundSync(tenantId, { forceFullSync: params.forceFullSync });
    }

    // Read directly from PostgreSQL contacts table scoped by tenantId (fast, non-blocking)
    try {
      const limit = params?.limit || 10000;
      const page = params?.page && params.page > 0 ? params.page : 1;
      const skip = params?.page ? (page - 1) * limit : 0;

      const rows = await prisma.contactRecord.findMany({
        where: { tenantId },
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      });

      // If DB has no contacts yet for this tenant, kick off an initial background sync
      if (rows.length === 0 && !params?.sync) {
        this.triggerBackgroundSync(tenantId);
      }

      return rows.map(mapRowToContact);
    } catch (dbErr: any) {
      logger.warn({ tenantId, dbErr: dbErr.message }, "Failed to read contacts from DB");
      return [];
    }
  },
};
