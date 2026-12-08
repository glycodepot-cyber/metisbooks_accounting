import { z } from "zod";

export const aiChatSchema = z.object({
  message: z.string().min(1, "Message cannot be empty").max(2000),
  conversationId: z.string().optional(),
  mode: z.enum(["copilot", "patient", "triage"]).default("copilot"),
  context: z
    .object({
      currentContactId: z.string().optional(),
      page: z.string().optional(),
      patientName: z.string().optional(),
    })
    .optional(),
});

export type AiChatInput = z.infer<typeof aiChatSchema>;

export const aiTriageSchema = z.object({
  symptoms: z.string().min(2, "Symptoms description is required"),
  painScale: z.number().int().min(1).max(10).default(5),
  durationDays: z.number().int().min(0).default(1),
  swelling: z.boolean().default(false),
  fever: z.boolean().default(false),
  bleeding: z.boolean().default(false),
});

export type AiTriageInput = z.infer<typeof aiTriageSchema>;

export const aiDraftSchema = z.object({
  contactName: z.string().min(1, "Contact name is required"),
  type: z.enum([
    "appointment_reminder",
    "post_op",
    "overdue_recall",
    "invoice_followup",
    "welcome",
  ]),
  channel: z.enum(["sms", "email"]).default("sms"),
  customNotes: z.string().optional(),
});

export type AiDraftInput = z.infer<typeof aiDraftSchema>;

export const aiParseInvoiceSchema = z.object({
  description: z.string().min(1, "Invoice description is required").max(8000),
  today: z.string().optional(),
  contacts: z
    .array(
      z.object({
        id: z.string().optional(),
        name: z.string(),
        email: z.string().optional(),
        phone: z.string().optional(),
      })
    )
    .optional(),
  products: z
    .array(
      z.object({
        id: z.string().optional(),
        sku: z.string().optional(),
        name: z.string(),
        price: z.number().optional(),
      })
    )
    .optional(),
});

export type AiParseInvoiceInput = z.infer<typeof aiParseInvoiceSchema>;
