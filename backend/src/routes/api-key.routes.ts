import { Router } from "express";
import { z } from "zod";
import { env } from "../config/env.js";
import { apiKeyService } from "../services/api-key.service.js";
import { votelClient } from "../integrations/votel/votel.client.js";
import { AppError } from "../middleware/error.middleware.js";
import { apiKeyController } from "../controllers/api-key.controller.js";
import { votelFeaturesController } from "../controllers/votel-features.controller.js";
import { requireAuth } from "../middleware/auth.middleware.js";

export const votelRouter = Router();

// ─── Connection Management ───────────────────────────────────────────────────
// Public: Clinic connects with tenantId and API key
votelRouter.post("/votel/connect", apiKeyController.connect);

// Protected: Disconnect clinic
votelRouter.post("/votel/disconnect", requireAuth, apiKeyController.disconnect);

// Protected: Get integration status
votelRouter.get("/votel/status", requireAuth, apiKeyController.status);

// ─── 0. Contacts & Leads ───────────────────────────────────────────────────────
votelRouter.get("/votel/contacts", requireAuth, votelFeaturesController.listContacts);

// ─── 1. AI Agents ─────────────────────────────────────────────────────────────
votelRouter.get("/votel/agents", requireAuth, votelFeaturesController.listAgents);
votelRouter.get("/votel/agents/:agentId", requireAuth, votelFeaturesController.getAgent);
votelRouter.patch("/votel/agents/:agentId/status", requireAuth, votelFeaturesController.toggleAgent);

// ─── 2. AI Calling ────────────────────────────────────────────────────────────
votelRouter.post("/votel/calls/outbound", requireAuth, votelFeaturesController.initiateCall);
votelRouter.get("/votel/calls", requireAuth, votelFeaturesController.searchCalls);
votelRouter.get("/votel/calls/:callId", requireAuth, votelFeaturesController.getCallStatus);
votelRouter.get("/votel/calls/:callId/transcript", requireAuth, votelFeaturesController.getCallTranscript);

// ─── 3. Appointments & Scheduling ─────────────────────────────────────────────
votelRouter.get("/votel/appointments/bookables", requireAuth, votelFeaturesController.listBookables);
votelRouter.get("/votel/appointments/context", requireAuth, votelFeaturesController.getBookingContext);
votelRouter.get("/votel/appointments", requireAuth, votelFeaturesController.listBookings);
votelRouter.post("/votel/appointments", requireAuth, votelFeaturesController.createBooking);

// ─── 4. Conversations & Messaging ─────────────────────────────────────────────
votelRouter.get("/votel/conversations", requireAuth, votelFeaturesController.listConversations);
votelRouter.get("/votel/contacts/:contactId/activity", requireAuth, votelFeaturesController.getContactActivity);
votelRouter.post("/votel/messages/sms", requireAuth, votelFeaturesController.sendSms);
votelRouter.post("/votel/messages/email", requireAuth, votelFeaturesController.sendEmail);

// ─── 5. Workflow Automation ───────────────────────────────────────────────────
votelRouter.get("/votel/workflows/:agentId", requireAuth, votelFeaturesController.getWorkflowStatus);
votelRouter.post("/votel/workflows/trigger", requireAuth, votelFeaturesController.triggerWorkflow);
votelRouter.post("/votel/workflows/activate", requireAuth, votelFeaturesController.activateWorkflow);

// ─── 6. Subaccount Provisioning ───────────────────────────────────────────────
const createSubaccountSchema = z.object({
  businessName: z.string().min(1, "Business name is required").max(200),
  firstName: z.string().min(1, "First name is required").max(120),
  lastName: z.string().min(1, "Last name is required").max(120),
  email: z.string().email("Valid email is required"),
  phone: z.string().optional(),
  website: z.string().optional(),
  address: z.string().optional(),
  city: z.string().optional(),
  state: z.string().optional(),
  postalCode: z.string().optional(),
  country: z.string().optional(),
  timeZone: z.string().optional(),
});

votelRouter.post("/votel/subaccounts", requireAuth, async (req, res, next) => {
  try {
    const input = createSubaccountSchema.parse(req.body);
    const tenantId = req.auth!.tenantId;

    let apiKey = env.VOTEL_AGENCY_API_KEY?.trim() || "";
    if (!apiKey) {
      try {
        apiKey = await apiKeyService.getValidApiKey(tenantId);
      } catch {
        throw new AppError(
          400,
          "No CRM API key configured. Connect your CRM in Settings or set VOTEL_AGENCY_API_KEY.",
          "CRM_API_KEY_MISSING"
        );
      }
    }

    const subaccount = await votelClient.createSubaccount(apiKey, input);
    res.status(201).json({
      success: true,
      subaccount,
      message: `Subaccount created for ${subaccount.businessName}. Credentials will be sent to ${subaccount.email}.`,
    });
  } catch (err) {
    next(err);
  }
});

// ─── 7. Votel Forms ───────────────────────────────────────────────────────────
const createFormSchema = z.object({
  name: z.string().min(1, "Form name is required").max(200),
  description: z.string().max(1000).optional(),
  fields: z
    .array(
      z.object({
        label: z.string().min(1),
        name: z.string().min(1),
        type: z.enum(["text", "email", "phone", "number", "textarea", "select"]).default("text"),
        required: z.boolean().optional(),
        placeholder: z.string().optional(),
      })
    )
    .min(1, "At least one field is required"),
});

votelRouter.post("/votel/forms", requireAuth, async (req, res, next) => {
  try {
    const input = createFormSchema.parse(req.body);
    const tenantId = req.auth!.tenantId;
    const apiKey = await apiKeyService.getValidApiKey(tenantId);
    const form = await votelClient.createForm(apiKey, input);
    res.status(201).json({
      success: true,
      form,
      message: `Form "${form.name}" added to CRM Forms successfully!`,
    });
  } catch (err) {
    next(err);
  }
});
