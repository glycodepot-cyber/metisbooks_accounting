import { Router } from "express";
import { requireAuth } from "../middleware/auth.middleware.js";
import { createContact, getContacts, syncContacts, getContactSyncStatus } from "../controllers/contacts.controller.js";
import { contactService } from "../services/contact.service.js";
import { contactCreateSchema } from "../schemas/contact.schema.js";
import { prisma } from "../lib/prisma.js";
import { env } from "../config/env.js";
import { apiKeyService } from "../services/api-key.service.js";
import { votelClient } from "../integrations/votel/votel.client.js";

export const contactsRouter = Router();

// Public MetisSuite website form submission (saves to DB + syncs to MetisSuite's main Votel account)
contactsRouter.post("/public", async (req, res, next) => {
  try {
    const body = contactCreateSchema.parse(req.body);
    let externalId: string | null = null;

    // Use MetisSuite's main Votel API key (env.VOTEL_AGENCY_API_KEY or default-clinic installation)
    let apiKey = env.VOTEL_AGENCY_API_KEY?.trim() || "";
    if (!apiKey) {
      try {
        apiKey = await apiKeyService.getValidApiKey("default-clinic");
      } catch {
        // fallback if default-clinic isn't connected yet
      }
    }

    if (apiKey) {
      try {
        const remote = await votelClient.createContact(apiKey, {
          ...body,
          tags: Array.isArray(body.tags) && body.tags.length > 0 ? body.tags : ["MetisSuite-Website-Form"],
        });
        externalId = remote?.id ? String(remote.id) : null;
      } catch {
        // Still persist locally in DB even if Votel is temporarily unreachable
      }
    }

    const saved = await prisma.contactRecord.create({
      data: {
        tenantId: "metissuite",
        externalId,
        firstName: body.firstName || "Customer",
        lastName: body.lastName || "",
        email: body.email || "",
        phone: body.phone || "",
        source: body.source || "Website",
        notes: String((body as any).notes || ""),
        tags: Array.isArray(body.tags) && body.tags.length > 0 ? body.tags : ["MetisSuite-Website-Form"],
      },
    });

    res.status(201).json({
      success: true,
      syncedToVotel: Boolean(externalId),
      contact: saved,
    });
  } catch (err) {
    next(err);
  }
});

// Public organization info for shareable full-page customer form
contactsRouter.get("/public/:orgId/info", async (req, res, next) => {
  try {
    const orgId = String(req.params.orgId || "").trim();
    const org = await prisma.organization.findFirst({
      where: {
        OR: [{ id: orgId }, { slug: orgId }],
      },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        website: true,
      },
    });
    res.status(200).json({
      organization: org || { id: orgId, name: "MetisSuite", email: "", phone: "", website: "" },
    });
  } catch (err) {
    next(err);
  }
});

// Public customer form submission (stores in DB + syncs to org's Votel CRM)
contactsRouter.post("/public/:orgId", async (req, res, next) => {
  try {
    const rawOrgId = String(req.params.orgId || "").trim();
    const org = await prisma.organization.findFirst({
      where: {
        OR: [{ id: rawOrgId }, { slug: rawOrgId }],
      },
      select: { id: true },
    });
    const tenantId = org?.id || rawOrgId || "default-clinic";
    const body = contactCreateSchema.parse(req.body);
    const result = await contactService.createEnquiry({
      ...body,
      source: body.source || "Website",
      tenantId,
    });
    res.status(201).json({ success: true, contact: result });
  } catch (err) {
    next(err);
  }
});

contactsRouter.get("/", requireAuth, getContacts);
contactsRouter.post("/", requireAuth, createContact);
contactsRouter.post("/sync", requireAuth, syncContacts);
contactsRouter.get("/sync-status", requireAuth, getContactSyncStatus);
