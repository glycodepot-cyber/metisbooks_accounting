import { z } from "zod";

export const crmStageIdSchema = z.enum([
  "new_lead",
  "qualified",
  "consultation_scheduled",
  "proposal_sent",
  "negotiation",
  "closed_won",
  "closed_lost",
]);

export type CrmStageId = z.infer<typeof crmStageIdSchema>;

export const crmDealCreateSchema = z.object({
  title: z.string().trim().min(1, "Deal title is required").max(255),
  value: z.coerce.number().min(0, "Deal value must be non-negative").default(0),
  currency: z.string().trim().min(1).max(12).default("USD"),
  stage: crmStageIdSchema.optional(),
  votelStage: z.string().trim().max(120).optional(),
  probability: z.coerce.number().int().min(0).max(100).optional(),
  contactId: z.string().trim().max(120).nullable().optional(),
  contactName: z.string().trim().max(255).nullable().optional(),
  contactEmail: z.string().trim().max(255).nullable().optional(),
  contactPhone: z.string().trim().max(64).nullable().optional(),
  contactRole: z.string().trim().max(80).default("Primary Contact"),
  source: z.string().trim().max(80).default("Votel AI"),
  expectedCloseDate: z.string().trim().max(32).nullable().optional(),
  notes: z.string().trim().max(4000).nullable().optional(),
  tags: z.array(z.string().trim()).optional(),
  externalVotelId: z.string().trim().max(120).nullable().optional(),
});

export const crmDealUpdateSchema = crmDealCreateSchema.partial();

export const crmContactLinkSchema = z.object({
  contactId: z.string().trim().nullable(),
  contactName: z.string().trim().max(255).nullable().optional(),
  contactEmail: z.string().trim().max(255).nullable().optional(),
  contactPhone: z.string().trim().max(64).nullable().optional(),
  contactRole: z.string().trim().max(80).optional(),
});

export const stageMappingRuleSchema = z.object({
  id: z.string().trim().min(1),
  votelStage: z.string().trim().min(1, "Votel stage key is required"),
  votelLabel: z.string().trim().min(1, "Votel stage label is required"),
  crmStage: crmStageIdSchema,
  probability: z.coerce.number().int().min(0).max(100),
  autoCreateDeal: z.boolean().default(true),
  syncBidirectional: z.boolean().default(true),
});

export const stageMappingUpdateSchema = z.object({
  mappings: z.array(stageMappingRuleSchema).min(1, "At least one stage mapping is required"),
});

export type CrmDealCreateInput = z.infer<typeof crmDealCreateSchema>;
export type CrmDealUpdateInput = z.infer<typeof crmDealUpdateSchema>;
export type CrmContactLinkInput = z.infer<typeof crmContactLinkSchema>;
export type StageMappingRule = z.infer<typeof stageMappingRuleSchema>;
