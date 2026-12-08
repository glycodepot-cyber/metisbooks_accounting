import pino from "pino";
import { env } from "../config/env.js";
import { contactService } from "./contact.service.js";
import { openAiClient } from "../lib/openai.client.js";
import type { AiChatInput, AiTriageInput, AiDraftInput, AiParseInvoiceInput } from "../schemas/ai.schema.js";

const logger = pino({ name: "ai-service", level: env.LOG_LEVEL });

export interface AiActionResult {
  type: "contact_created" | "appointment_suggested" | "triage_alert" | "info_retrieved";
  success: boolean;
  data?: Record<string, unknown>;
  message: string;
}

export interface AiChatResponse {
  reply: string;
  intent: string;
  confidence: number;
  actionResult?: AiActionResult;
  suggestedReplies: string[];
  conversationId: string;
}

export interface AiTriageResponse {
  urgency: "EMERGENCY" | "URGENT" | "ROUTINE";
  severityScore: number;
  clinicalSummary: string;
  recommendedAction: string;
  suggestedAppointmentType: string;
  warningNotice: string;
}

// Dental knowledge base for clinic procedures & FAQs
const DENTAL_PROCEDURES = [
  {
    name: "Comprehensive Dental Cleaning & Exam",
    duration: "45-60 min",
    costEstimate: "$120 - $180",
    description: "Includes ultrasonic scaling, tartar removal, polishing, periodontal pocket depth check, and oral cancer screening.",
  },
  {
    name: "Professional In-Office Teeth Whitening",
    duration: "60 min",
    costEstimate: "$350 - $550",
    description: "Laser or LED-activated hydrogen peroxide whitening that brightens teeth up to 8 shades in a single session.",
  },
  {
    name: "Tooth-Colored Composite Fillings",
    duration: "30-45 min",
    costEstimate: "$150 - $300 per tooth",
    description: "Natural-looking resin restoration matched to tooth enamel shade for cavities and minor chip repairs.",
  },
  {
    name: "Endodontic Therapy (Root Canal)",
    duration: "60-90 min",
    costEstimate: "$800 - $1,400",
    description: "Clearing infection from the pulp chamber, sterilizing root canals, and sealing with gutta-percha to save the natural tooth.",
  },
  {
    name: "Dental Implants & Crown Placement",
    duration: "Multi-stage (3-6 mos)",
    costEstimate: "$2,500 - $4,500 total",
    description: "Titanium post surgically anchored into the jawbone, topped with an abutment and custom porcelain crown.",
  },
  {
    name: "Clear Aligners / Orthodontic Consultation",
    duration: "30 min initial scan",
    costEstimate: "$3,000 - $6,000",
    description: "Digital 3D intraoral scan and computerized treatment simulation for discrete teeth straightening.",
  },
];

export const aiService = {
  /**
   * Main conversational CRM reasoning engine
   */
  async processChatMessage(
    input: AiChatInput,
    tenantId: string
  ): Promise<AiChatResponse> {
    const rawMsg = input.message.trim();
    const lower = rawMsg.toLowerCase();
    const convId = input.conversationId || `conv_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;

    logger.info({ tenantId, mode: input.mode, message: rawMsg }, "Processing AI CRM message");

    // 1. Check for Contact Creation intent (e.g., "Add contact John Doe john@mail.com 555-1234")
    const createContactMatch = this.detectCreateContactIntent(rawMsg);
    if (createContactMatch) {
      try {
        const created = await contactService.createEnquiry({
          tenantId,
          firstName: createContactMatch.firstName,
          lastName: createContactMatch.lastName || "Patient",
          email: createContactMatch.email || `${createContactMatch.firstName.toLowerCase()}@patient-demo.com`,
          phone: createContactMatch.phone || "+1 (555) 000-0000",
          source: "Social Media",
          tags: ["AI-Copilot-Lead", "Website"],
        });

        return {
          reply: `✅ **Contact successfully created in Votel CRM!**\n\n- **Name:** ${createContactMatch.firstName} ${createContactMatch.lastName || ""}\n- **Email:** ${createContactMatch.email || "Generated from prompt"}\n- **Phone:** ${createContactMatch.phone || "Not provided"}\n- **CRM Sync:** Active tenant \`${tenantId}\`\n\nWould you like me to schedule an initial consultation or draft a welcome SMS for this contact?`,
          intent: "create_contact",
          confidence: 0.96,
          actionResult: {
            type: "contact_created",
            success: true,
            data: created as unknown as Record<string, unknown>,
            message: `Created contact ${createContactMatch.firstName} ${createContactMatch.lastName || ""}`,
          },
          suggestedReplies: [
            `📅 Schedule cleaning for ${createContactMatch.firstName}`,
            `✉️ Draft welcome SMS for ${createContactMatch.firstName}`,
            "🔍 View all CRM contacts",
          ],
          conversationId: convId,
        };
      } catch (err: unknown) {
        const errorMsg = err instanceof Error ? err.message : String(err);
        return {
          reply: `⚠️ I parsed the contact details (**${createContactMatch.firstName} ${createContactMatch.lastName || ""}**), but encountered an issue syncing with HighLevel CRM API: *${errorMsg}*.\n\nPlease check your location authorization token in Settings or retry.`,
          intent: "create_contact",
          confidence: 0.85,
          actionResult: {
            type: "contact_created",
            success: false,
            message: errorMsg,
          },
          suggestedReplies: ["Retry contact creation", "Check CRM integration status", "Help"],
          conversationId: convId,
        };
      }
    }

    // 2. Check for Emergency Triage or Pain
    if (
      lower.includes("emergency") ||
      lower.includes("severe pain") ||
      lower.includes("knocked out") ||
      lower.includes("bleeding") ||
      lower.includes("swelling") ||
      lower.includes("broken tooth") ||
      lower.includes("throbbing")
    ) {
      return {
        reply: `🚨 **Dental Triage Alert: Urgent Case Detected**\n\nBased on your report of dental distress:\n\n1. **Immediate Guidance:** If you have severe swelling affecting your airway/eye, uncontrolled bleeding, or high fever, seek emergency hospital care (ER) immediately.\n2. **For Broken / Knocked Out Tooth:** Keep the tooth moist in milk or saliva. Do not scrub the root! Time is critical (ideal replantation within 60 minutes).\n3. **Priority Clinic Booking:** We have flagged this location's emergency slots. Recommended booking: **Emergency Dental Exam (Same-Day)**.\n\nWould you like me to flag the on-call dentist or prepare an urgent appointment slot?`,
        intent: "triage_emergency",
        confidence: 0.98,
        actionResult: {
          type: "triage_alert",
          success: true,
          message: "Emergency symptoms triaged",
          data: { urgency: "URGENT", flags: ["pain", "potential infection"] },
        },
        suggestedReplies: [
          "Book same-day emergency slot",
          "Send post-op pain instructions",
          "Call practice reception directly",
        ],
        conversationId: convId,
      };
    }

    // 3. Check for Appointment Scheduling Intent
    if (
      lower.includes("book") ||
      lower.includes("schedule") ||
      lower.includes("appointment") ||
      lower.includes("consult") ||
      lower.includes("visit")
    ) {
      return {
        reply: `📅 **Appointment Booking Assistant**\n\nI can schedule dental visits directly into your Votel CRM calendar.\n\n**Next Available Slots for Clinic (${tenantId}):**\n- 🗓️ **Tomorrow, 10:00 AM** — Dr. Smith (Cleaning & Hygiene)\n- 🗓️ **Tomorrow, 2:30 PM** — Dr. Smith (Comprehensive Exam)\n- 🗓️ **Thursday, 11:15 AM** — Dr. Vance (Cosmetic & Aligners Consult)\n\nWho should I book this for? You can tell me the patient's name and preferred time (e.g., *"Book John Doe for Thursday 11:15 AM"*).`,
        intent: "book_appointment",
        confidence: 0.92,
        actionResult: {
          type: "appointment_suggested",
          success: true,
          message: "Available slots fetched",
          data: {
            availableSlots: ["Tomorrow 10:00 AM", "Tomorrow 2:30 PM", "Thursday 11:15 AM"],
          },
        },
        suggestedReplies: [
          "Book Tomorrow 10:00 AM",
          "Book Thursday 11:15 AM",
          "Check teeth whitening availability",
        ],
        conversationId: convId,
      };
    }

    // 4. Check for Pricing, Procedures or Services FAQ
    if (
      lower.includes("price") ||
      lower.includes("cost") ||
      lower.includes("service") ||
      lower.includes("treatment") ||
      lower.includes("cleaning") ||
      lower.includes("whitening") ||
      lower.includes("root canal") ||
      lower.includes("implant") ||
      lower.includes("aligner")
    ) {
      const matching = DENTAL_PROCEDURES.filter((p) =>
        lower.includes(p.name.toLowerCase().split(" ")[0]) ||
        lower.includes(p.name.toLowerCase().split(" ")[1] || "")
      );

      const items = (matching.length > 0 ? matching : DENTAL_PROCEDURES.slice(0, 3))
        .map(
          (p) =>
            `• **${p.name}**\n  - Estimated Fee: \`${p.costEstimate}\`\n  - Chair Time: ${p.duration}\n  - Details: ${p.description}`
        )
        .join("\n\n");

      return {
        reply: `🦷 **Dental Practice Procedures & Fee Guide**\n\nHere are details for our most common clinical services:\n\n${items}\n\n*Note: Insurance coverage (PPO/Delta/Cigna) frequently covers preventative cleanings at 80-100%. We can run automated benefits verification before the visit.*`,
        intent: "pricing_faq",
        confidence: 0.94,
        actionResult: {
          type: "info_retrieved",
          success: true,
          message: "Dental procedure details retrieved",
        },
        suggestedReplies: [
          "Do you take dental insurance?",
          "How long does teeth whitening last?",
          "Book an initial exam",
        ],
        conversationId: convId,
      };
    }

    // 5. CRM Leads / Metrics / Sync Status query
    if (
      lower.includes("leads") ||
      lower.includes("contacts") ||
      lower.includes("sync") ||
      lower.includes("stats") ||
      lower.includes("status") ||
      lower.includes("metrics")
    ) {
      return {
        reply: `📊 **Metis CRM Live Health & Activity**\n\n- **CRM Provider:** Votel CRM\n- **Active Tenant ID:** \`${tenantId}\`\n- **Sync Worker:** Active polling worker (sync_runs & sync_events)\n- **Recent Lead Activity:**\n  - Jane Smith (*Website form*) — Follow-up pending\n  - Michael Chen (*Referral*) — Appointment confirmed\n  - Priya Patel (*Social ad*) — High intent for Clear Aligners\n\nWhat action would you like to take on your CRM leads today?`,
        intent: "crm_metrics",
        confidence: 0.91,
        actionResult: {
          type: "info_retrieved",
          success: true,
          message: "CRM metrics retrieved",
        },
        suggestedReplies: [
          "➕ Add new patient lead",
          "✉️ Draft recall campaign SMS",
          "🔍 Search patient contacts",
        ],
        conversationId: convId,
      };
    }

    // 6. Draft Follow-up SMS / Email
    if (lower.includes("draft") || lower.includes("sms") || lower.includes("message") || lower.includes("reminder") || lower.includes("email")) {
      return {
        reply: `💬 **AI Communication Assistant**\n\nHere is a drafted friendly patient follow-up ready to send via HighLevel SMS:\n\n> *"Hi [First Name]! This is Dr. Smith's dental team at Metis Dental. It's time for your periodic hygiene cleaning and preventive exam to keep your smile shining! 🦷 Click here to choose a time that fits your schedule: [Booking Link]. Reply STOP to opt out."*\n\nWould you like me to customize this for a specific patient or change the tone?`,
        intent: "draft_message",
        confidence: 0.93,
        suggestedReplies: [
          "Make it more urgent for overdue checkups",
          "Draft post-treatment instructions instead",
          "Send via HighLevel SMS",
        ],
        conversationId: convId,
      };
    }

    // 7. Dynamic conversational answer with OpenAI
    if (openAiClient.isConfigured()) {
      try {
        const completion = await openAiClient.chatCompletion(
          [
            {
              role: "system",
              content:
                "You are the intelligent Metis AI Dental CRM Copilot for a modern dental clinic. Help users with scheduling, treatments, practice administration, patient communications, and clinical triage recommendations accurately and professionally in clear Markdown.",
            },
            {
              role: "user",
              content: rawMsg,
            },
          ],
          { model: env.OPENAI_MODEL }
        );

        if (completion.content) {
          return {
            reply: completion.content,
            intent: "openai_chat",
            confidence: 0.95,
            suggestedReplies: [
              "📅 Next available appointment slots",
              "➕ Add new patient lead",
              "🚨 Emergency dental triage",
              "📊 Show CRM metrics",
            ],
            conversationId: convId,
          };
        }
      } catch (e) {
        logger.warn({ err: e }, "OpenAI completion failed, falling back to rule base");
      }
    }

    // Default friendly fallback
    return {
      reply: `👋 Hello! I am your **Metis AI Dental CRM Copilot**.\n\nI can help you streamline clinic administration and patient care:\n\n- 📋 **CRM Operations:** Create or look up patient contacts (e.g. *"Add contact Emily Rose 555-4321"*)\n- 📅 **Scheduling:** Check available appointment slots and schedule exams\n- 🚨 **Emergency Triage:** Evaluate acute dental pain or broken teeth symptoms\n- 💡 **Practice FAQs:** Provide pricing and details on cleanings, crowns, and whitening\n- ✉️ **Patient Communications:** Draft personalized recall SMS and post-op care tips\n\nHow can I assist you right now?`,
      intent: "general_help",
      confidence: 0.88,
      suggestedReplies: [
        "➕ Add new patient contact",
        "📅 Check available appointment slots",
        "🚨 Emergency dental triage",
        "🦷 Dental cleaning & whitening costs",
      ],
      conversationId: convId,
    };
  },

  /**
   * Evaluates patient symptoms and provides triage grading
   */
  async triageSymptoms(input: AiTriageInput): Promise<AiTriageResponse> {
    const { painScale, swelling, fever, bleeding, symptoms } = input;
    const lower = symptoms.toLowerCase();

    let urgency: "EMERGENCY" | "URGENT" | "ROUTINE" = "ROUTINE";
    let score = painScale * 10;

    if (swelling) score += 25;
    if (fever) score += 20;
    if (bleeding) score += 15;
    if (lower.includes("swallow") || lower.includes("breathe") || lower.includes("throat")) {
      score += 40;
    }

    if (score >= 65 || (swelling && fever) || lower.includes("swallow") || lower.includes("breathe")) {
      urgency = "EMERGENCY";
    } else if (score >= 35 || painScale >= 6 || swelling || bleeding) {
      urgency = "URGENT";
    } else {
      urgency = "ROUTINE";
    }

    const clinicalSummary = `Patient reports "${symptoms}" with pain level ${painScale}/10.${
      swelling ? " Visible facial/gum swelling reported." : ""
    }${fever ? " Elevated temperature reported." : ""}${bleeding ? " Bleeding present." : ""}`;

    let recommendedAction = "";
    let suggestedAppointmentType = "";

    switch (urgency) {
      case "EMERGENCY":
        recommendedAction = "IMMEDIATE MEDICAL/DENTAL INTERVENTION: Risk of spreading infection (cellulitis/abscess). If breathing or swallowing is impaired, advise patient to go to nearest Emergency Room immediately.";
        suggestedAppointmentType = "Emergency Surgical / Hospital Triage";
        break;
      case "URGENT":
        recommendedAction = "SAME-DAY CLINIC EVALUATION: Patient requires clinical inspection within 12-24 hours. Prescribe cold compress, avoid hot foods, and prepare operatory for pulp vitality testing or drainage.";
        suggestedAppointmentType = "Same-Day Emergency Dental Visit";
        break;
      case "ROUTINE":
        recommendedAction = "SCHEDULE ROUTINE APPOINTMENT: Symptoms indicate mild sensitivity or early decay. Schedule comprehensive dental examination and bitewing X-rays within regular practice hours.";
        suggestedAppointmentType = "Standard Dental Exam & Consultation";
        break;
    }

    return {
      urgency,
      severityScore: Math.min(score, 100),
      clinicalSummary,
      recommendedAction,
      suggestedAppointmentType,
      warningNotice: "Metis AI Triage is an administrative clinical guidance tool and does not substitute a licensed dentist's physical examination.",
    };
  },

  /**
   * Drafts personalized patient SMS or Email communications
   */
  async draftMessage(input: AiDraftInput): Promise<{ message: string; subject?: string }> {
    const { contactName, type, channel, customNotes } = input;

    let text = "";
    let subject = undefined;

    switch (type) {
      case "appointment_reminder":
        subject = `Reminder: Dental Visit at Metis Dental`;
        text = channel === "sms"
          ? `Hi ${contactName}! This is a quick reminder of your dental appointment tomorrow at Metis Dental. Please arrive 10 min early. Reply 1 to Confirm or call us to reschedule. See you soon!`
          : `Dear ${contactName},\n\nWe look forward to welcoming you for your upcoming appointment at Metis Dental.\n\nPlease remember to bring your insurance card and arrive a few minutes early to update any health history.\n\nWarm regards,\nThe Metis Dental Team`;
        break;
      case "post_op":
        subject = `Post-Treatment Care Instructions — Metis Dental`;
        text = channel === "sms"
          ? `Hi ${contactName}, checking in after your procedure today! Avoid hot liquids and vigorous rinsing for 24h. Take prescribed medication as directed. Call us immediately if you experience unusual discomfort.`
          : `Dear ${contactName},\n\nThank you for visiting us today. To ensure a smooth and comfortable recovery, please adhere to these post-procedure recommendations:\n- Avoid drinking through straws or smoking for 48 hours.\n- Apply cold packs in 15-minute intervals if mild swelling occurs.\n- Maintain soft diet today.\n\nIf you have any questions, our team is on call.\n\nBest wishes,\nDr. Smith & Team`;
        break;
      case "overdue_recall":
        subject = `Time for your dental checkup & cleaning!`;
        text = channel === "sms"
          ? `Hi ${contactName}! We noticed it's been over 6 months since your last cleaning. Protecting your teeth prevents costly repairs down the road! Click here to pick a quick time: [Booking Link]`
          : `Dear ${contactName},\n\nOur records show your preventive dental hygiene exam is due. Regular cleanings are essential for plaque removal and early detection.\n\nBook online anytime at [Booking Link] or reply to this email.\n\nSincerely,\nMetis Dental Clinic`;
        break;
      case "invoice_followup":
        subject = `Statement from Metis Dental Practice`;
        text = channel === "sms"
          ? `Hi ${contactName}, you have a pending statement of $120.00 from your recent visit. You can securely pay online with Apple Pay / Card at: [Payment Link]. Thank you!`
          : `Dear ${contactName},\n\nAttached is your latest itemized dental billing statement. If your insurance has recently updated, please contact our billing department.\n\nYou can pay securely online via [Payment Link].\n\nWarm regards,\nBilling Office`;
        break;
      case "welcome":
        subject = `Welcome to Metis Dental Practice!`;
        text = channel === "sms"
          ? `Welcome to the Metis Dental family, ${contactName}! 🦷 We're excited to look after your smile. You can fill out new patient forms ahead of time here: [Portal Link]`
          : `Dear ${contactName},\n\nThank you for choosing Metis Dental as your healthcare partner! Our team is dedicated to providing gentle, modern dental care in a comfortable environment.\n\nWe look forward to meeting you soon!\n\nWarmly,\nThe Metis Dental Team`;
        break;
    }

    if (customNotes) {
      text += channel === "sms" ? ` Note: ${customNotes}` : `\n\nAdditional Note: ${customNotes}`;
    }

    return { message: text, subject };
  },

  /**
   * Helper to parse "Add contact Jane Doe jane@example.com 555-1234"
   */
  detectCreateContactIntent(message: string): {
    firstName: string;
    lastName: string;
    email?: string;
    phone?: string;
  } | null {
    const lower = message.toLowerCase();
    const isCreate =
      lower.startsWith("add contact") ||
      lower.startsWith("create contact") ||
      lower.startsWith("new contact") ||
      lower.startsWith("new lead") ||
      lower.startsWith("add patient");

    if (!isCreate) return null;

    // Remove the command prefix
    const cleaned = message
      .replace(/^(add contact|create contact|new contact|new lead|add patient):?/i, "")
      .trim();

    // Extract email if present
    const emailMatch = cleaned.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
    const email = emailMatch ? emailMatch[0] : undefined;

    // Extract phone if present (e.g., 555-1234, +1..., (555)...)
    const phoneMatch = cleaned.match(/(\+?\d{1,3}[-.\s]?)?(\(?\d{3}\)?[-.\s]?)?\d{3}[-.\s]?\d{4}/);
    const phone = phoneMatch ? phoneMatch[0] : undefined;

    // Extract name by stripping email and phone
    let namePart = cleaned;
    if (email) namePart = namePart.replace(email, "");
    if (phone) namePart = namePart.replace(phone, "");
    namePart = namePart.replace(/email:?|phone:?|name:?/gi, "").trim();

    const nameTokens = namePart.split(/\s+/).filter(Boolean);
    const firstName = nameTokens[0] || "New";
    const lastName = nameTokens.slice(1).join(" ") || "Lead";

    return { firstName, lastName, email, phone };
  },

  /**
   * Parse a free-form natural language invoice description into structured invoice fields using OpenAI
   */
  async parseInvoiceDescription(input: AiParseInvoiceInput) {
    if (!openAiClient.isConfigured()) {
      return {
        source: "unavailable" as const,
        parsed: null,
      };
    }

    const today = input.today || new Date().toISOString().split("T")[0];
    const contactsContext =
      input.contacts && input.contacts.length > 0
        ? `Known CRM Contacts (match by name/email if applicable and return matchedContactId):\n${JSON.stringify(
            input.contacts.slice(0, 50)
          )}`
        : "No CRM contacts provided.";
    const productsContext =
      input.products && input.products.length > 0
        ? `Known Product Catalog (match by name/SKU if applicable and use their SKU and unit price if price is not explicitly overridden):\n${JSON.stringify(
            input.products.slice(0, 50)
          )}`
        : "No product catalog provided.";

    const systemPrompt = `You are an expert billing and invoice extraction assistant.
Extract structured invoice data from the user's free-form description.
Today's date is ${today}.

${contactsContext}

${productsContext}

Return ONLY a valid JSON object with these exact keys:
{
  "clientName": string,
  "clientEmail": string,
  "clientPhone": string,
  "clientAddress": string,
  "clientStreet": string,
  "clientCity": string,
  "clientState": string,
  "clientZip": string,
  "clientCountry": string,
  "matchedContactId": string | null,
  "items": [
    {
      "code": string,
      "description": string,
      "quantity": number,
      "rate": number
    }
  ],
  "taxPercentage": number,
  "discountPercentage": number,
  "freightAmount": number,
  "dueDate": string (YYYY-MM-DD, default 14 days after ${today} if not specified),
  "status": "draft" | "sent" | "paid" | "overdue",
  "purchaseOrderNumber": string | null,
  "notes": string | null
}

Rules:
- Infer reasonable values from natural language (e.g., "net 30" or "due in 30 days" -> add 30 days to ${today}).
- If a product matches the catalog, use its SKU as "code" and its price as "rate" unless the user specified a different price.
- If no SKU is known, generate a clean code like "ITEM-01", "ITEM-02".
- Always return at least one item if any work/product/service is mentioned.
- Use empty string "" for unknown text fields, 0 for unknown numbers, and "USA" for clientCountry if not specified.`;

    try {
      const completion = await openAiClient.chatCompletion(
        [
          { role: "system", content: systemPrompt },
          { role: "user", content: input.description },
        ],
        {
          temperature: 0.1,
          max_tokens: 1500,
          response_format: { type: "json_object" },
        }
      );

      const rawJson = JSON.parse(completion.content || "{}");
      return {
        source: "openai" as const,
        model: completion.model,
        parsed: rawJson,
      };
    } catch (err) {
      logger.warn({ err }, "OpenAI invoice parsing failed");
      return {
        source: "unavailable" as const,
        parsed: null,
      };
    }
  },
};
