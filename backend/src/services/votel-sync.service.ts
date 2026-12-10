import { env } from "../config/env.js";
import { prisma } from "../lib/prisma.js";
import { decryptToken } from "../security/token-encryption.js";
import { votelClient } from "../integrations/votel/votel.client.js";
import { crmService } from "./crm.service.js";
import {
  financialSyncService,
  isFinancialSyncFeatureEnabled,
  isOutboundEchoEvent,
} from "./financial-sync.service.js";
import { InstallationStatus, SyncEventStatus } from "@prisma/client";
import pino from "pino";

const logger = pino({ name: "votel-sync-service", level: env.LOG_LEVEL });

export const votelSyncService = {
  async getLastSyncCursor(installationId: string): Promise<Date | null> {
    const lastRun = await prisma.syncRun.findFirst({
      where: {
        installationId,
        status: "completed",
      },
      orderBy: { startedAt: "desc" },
      select: { startedAt: true },
    });
    return lastRun?.startedAt || null;
  },

  async syncInstallation(installationId: string): Promise<void> {
    const installation = await prisma.installation.findUnique({
      where: { id: installationId },
    });

    if (
      !installation ||
      installation.status !== InstallationStatus.active ||
      !installation.votelApiKeyEncrypted
    ) {
      return;
    }

    const tenantId = installation.tenantId;
    let apiKey = "";
    try {
      apiKey = decryptToken(installation.votelApiKeyEncrypted);
    } catch (err: any) {
      logger.error({ installationId, tenantId, err }, "Failed to decrypt Votel API key");
      return;
    }

    const lastSync = await this.getLastSyncCursor(installationId);
    const updatedAfter = lastSync ? lastSync.toISOString() : undefined;

    const syncRun = await prisma.syncRun.create({
      data: {
        installationId,
        operationName: "votel_poll_sync",
        status: "running",
        startedAt: new Date(),
      },
    });

    let processedCount = 0;
    let errorCount = 0;
    let errorCode: string | null = null;

    try {
      // 1. Fetch contacts from Votel across all pages (up to 200 pages / 20,000 contacts)
      let contactPage = 1;
      const pageSize = 100;
      const maxContactPages = 200;
      const seenContactIds = new Set<string>();
      let hasMoreContacts = true;

      while (hasMoreContacts && contactPage <= maxContactPages) {
        const contacts = await votelClient.listContacts(apiKey, { updatedAfter, limit: pageSize, page: contactPage });
        if (!contacts || contacts.length === 0) {
          hasMoreContacts = false;
          break;
        }
        const pageContactsToUpsert: any[] = [];
        let addedOnPage = 0;
        for (const contact of contacts) {
          const extId = contact.id ? String(contact.id) : null;
          if (extId && seenContactIds.has(extId)) {
            continue;
          }
          if (extId) seenContactIds.add(extId);
          addedOnPage++;

          if (isOutboundEchoEvent(contact as any)) {
            logger.debug({ installationId, contactId: contact.id }, "Skipping outbound MetisSuite echo event");
            continue;
          }
          if (extId) {
            pageContactsToUpsert.push({ contact, extId });
          }
        }

        // Batch upsert contacts in chunks of 100 instead of 1-by-1
        for (let i = 0; i < pageContactsToUpsert.length; i += 100) {
          const chunk = pageContactsToUpsert.slice(i, i + 100);
          try {
            await prisma.$transaction(
              chunk.map(({ contact, extId }) =>
                prisma.contactRecord.upsert({
                  where: {
                    tenantId_externalId: {
                      tenantId,
                      externalId: extId,
                    },
                  },
                  update: {
                    firstName: contact.firstName || "Contact",
                    lastName: contact.lastName || "",
                    email: contact.email || "",
                    phone: contact.phone || "",
                    source: "CRM Sync",
                    tags: Array.isArray(contact.tags) ? contact.tags.map(String) : [],
                  },
                  create: {
                    tenantId,
                    externalId: extId,
                    firstName: contact.firstName || "Contact",
                    lastName: contact.lastName || "",
                    email: contact.email || "",
                    phone: contact.phone || "",
                    source: "CRM Sync",
                    notes: "",
                    tags: Array.isArray(contact.tags) ? contact.tags.map(String) : [],
                  },
                })
              )
            );
            processedCount += chunk.length;
          } catch (e: any) {
            errorCount += chunk.length;
            logger.warn({ installationId, page: contactPage, chunkSize: chunk.length, err: e }, "Failed to batch upsert contacts");
          }
        }

        if (pageContactsToUpsert.length > 0) {
          try {
            await prisma.syncEvent.create({
              data: {
                installationId,
                syncRunId: syncRun.id,
                eventType: "contacts.batch_synced",
                payload: { page: contactPage, count: pageContactsToUpsert.length } as any,
                status: SyncEventStatus.synced,
                processedAt: new Date(),
              },
            });
          } catch (e: any) {
            logger.warn({ installationId, page: contactPage, err: e }, "Failed to record contact batch sync event");
          }
        }
        if (contacts.length < pageSize || addedOnPage === 0) {
          hasMoreContacts = false;
        } else {
          contactPage++;
        }
      }

      // 2. Fetch appointments from Votel across all pages
      let apptPage = 1;
      let hasMoreAppts = true;

      while (hasMoreAppts && apptPage <= 10) {
        const appointments = await votelClient.listAppointments(apiKey, { updatedAfter, limit: pageSize, page: apptPage });
        for (const appointment of appointments) {
          try {
            await prisma.syncEvent.create({
              data: {
                installationId,
                syncRunId: syncRun.id,
                eventType: "appointment.updated",
                payload: appointment as any,
                status: SyncEventStatus.synced,
                processedAt: new Date(),
              },
            });
            processedCount++;
          } catch (e: any) {
            errorCount++;
            logger.warn({ installationId, appointmentId: appointment.id, err: e }, "Failed to record appointment sync event");
          }
        }
        if (appointments.length < pageSize) {
          hasMoreAppts = false;
        } else {
          apptPage++;
        }
      }

      // 3. Fetch deals from Votel and apply CRM stage mapping & contact relationships
      const syncDealsResult = await crmService.syncDealsFromVotel(tenantId);
      for (const deal of syncDealsResult.deals) {
        try {
          await prisma.syncEvent.create({
            data: {
              installationId,
              syncRunId: syncRun.id,
              eventType: "deal.updated",
              payload: deal as any,
              status: SyncEventStatus.synced,
              processedAt: new Date(),
            },
          });
          processedCount++;
        } catch (e: any) {
          errorCount++;
          logger.warn({ installationId, dealId: deal.id, err: e }, "Failed to record deal sync event");
        }
      }

      // 4. Phase 5: Financial Document Sync (Strictly gated by feature flag, disabled by default)
      if (isFinancialSyncFeatureEnabled()) {
        await financialSyncService.ensureSeeded(tenantId);
      } else {
        logger.debug(
          { installationId, tenantId },
          "Phase 5 Votel financial document outbound sync skipped (VOTEL_FINANCIAL_SYNC_ENABLED=false)"
        );
      }

      await prisma.syncRun.update({
        where: { id: syncRun.id },
        data: {
          status: "completed",
          processedCount,
          errorCount,
          finishedAt: new Date(),
        },
      });

      logger.info(
        { installationId, tenantId, processedCount, errorCount },
        "Votel sync completed successfully"
      );
    } catch (err: any) {
      errorCode = err?.code || "SYNC_ERROR";
      logger.error({ installationId, tenantId, err }, "Error running Votel sync for installation");

      await prisma.syncRun.update({
        where: { id: syncRun.id },
        data: {
          status: "error",
          processedCount,
          errorCount: errorCount + 1,
          errorCode,
          finishedAt: new Date(),
        },
      });
    }
  },

  async syncAllActiveInstallations(): Promise<void> {
    const installations = await prisma.installation.findMany({
      where: {
        status: InstallationStatus.active,
        votelApiKeyEncrypted: { not: null },
      },
      select: { id: true },
    });

    for (const inst of installations) {
      await this.syncInstallation(inst.id);
    }
  },
};

