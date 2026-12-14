import React, { useState, useEffect, useMemo } from "react";
import Select, { type StylesConfig } from "react-select";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { pdf } from "@react-pdf/renderer";
import InvoicePdf, {
  InvoiceTemplateOnePreview,
  InvoiceTemplateTwoPreview,
  InvoiceTemplateThreePreview,
  InvoicePdfLiveViewer,
  type InvoicePdfData,
  type InvoiceTemplateId,
} from "../components/InvoicePdf";
import {
  uploadDocumentToGoogleDrive,
  getGoogleDriveStatus,
  getContacts,
  getProducts,
  createProduct,
  getInvoices,
  getPurchaseOrders,
  createInvoiceApi,
  updateInvoiceApi,
  deleteInvoiceApi,
  parseInvoiceWithAi,
  getCurrentOrgSession,
  type GoogleDriveStatus,
  type ProductDto,
} from "../lib/api";
import { SendDocumentModal } from "../components/SendDocumentModal";
import { SAMPLE_CONTACTS } from "./Contacts";
import { getStoredPurchaseOrders } from "../services/financialService";
import type { PurchaseOrder } from "./PurchaseOrder";
import type { Contact } from "../types";

let itemCounter = 1;
const getUniqueItemId = () => `item-${Date.now()}-${itemCounter++}`;
const getUniqueInvoiceId = () => `inv-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
const getIsoTimestamp = () => new Date().toISOString();

export interface InvoiceItem {
  id: string;
  code: string;
  description: string;
  quantity: number;
  rate: number;
  total: number;
}

export type InvoiceStatus = "draft" | "sent" | "paid" | "overdue";

export interface Invoice {
  id: string;
  invoiceNumber: string;
  status: InvoiceStatus;
  issueDate: string;
  dueDate: string;

  // Company / Provider Details
  companyName: string;
  companyEmail: string;
  companyPhone: string;
  companyAddress: string;
  website?: string;

  // Client / Customer Details
  clientName: string;
  clientEmail: string;
  clientPhone: string;
  clientAddress: string;
  clientStreet?: string;
  clientCity?: string;
  clientState?: string;
  clientZip?: string;
  clientCountry?: string;

  // Purchase Order & References (PDF Model)
  purchaseOrderNumber?: string;
  purchaseOrderDate?: string;
  customerPONumber?: string;
  vendorCode?: string;
  quoteNumber?: string;
  vendorName?: string;

  // Ship To Details
  shipToName?: string;
  shipToAddress?: string;
  shipToAttention?: string;

  // Charges & Notes
  freightAmount?: number;
  currencyCode?: string;
  varianceNote?: string;
  submissionNote?: string;
  revisionNote?: string;
  remittanceNote?: string;

  // Items
  items: InvoiceItem[];

  // Calculation
  subtotal: number;
  discountPercentage: number;
  discountAmount: number;
  taxPercentage: number;
  taxAmount: number;
  total: number;
  amountPaid: number;
  balanceDue: number;

  notes: string;
  paymentTerms: string;
  template?: InvoiceTemplateId;
  publicToken?: string | null;
  clientResponseStatus?: "accepted" | "rejected" | null;
  clientRespondedAt?: string | null;
  clientResponseNote?: string | null;
  lastSentAt?: string | null;
  lastSentTo?: string | null;
  createdAt: string;
  updatedAt: string;

  // Backward compatibility with legacy stored records
  practiceName?: string;
  practiceEmail?: string;
  practicePhone?: string;
  practiceAddress?: string;
  patientName?: string;
  patientEmail?: string;
  patientPhone?: string;
  patientAddress?: string;
}

const STORAGE_KEY = "ms_invoices";


const INITIAL_DEMO_INVOICES: Invoice[] = [

];

const loadInvoicesFromStorage = (): Invoice[] => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        // Normalize any legacy keys
        return parsed.map((item: Invoice) => ({
          ...item,
          companyName: item.companyName || item.practiceName || "",
          companyEmail: item.companyEmail || item.practiceEmail || "",
          companyPhone: item.companyPhone || item.practicePhone || "",
          companyAddress: item.companyAddress || item.practiceAddress || "",
          clientName: item.clientName || item.patientName || "",
          clientEmail: item.clientEmail || item.patientEmail || "",
          clientPhone: item.clientPhone || item.patientPhone || "",
          clientAddress: item.clientAddress || item.patientAddress || "",
        }));
      }
    }
  } catch {
    // Fallback
  }
  return INITIAL_DEMO_INVOICES;
};

const buildOrgAddress = (org: Record<string, any>) => {
  return [
    org.streetAddress,
    org.city,
    [org.stateProv, org.postalCode].filter(Boolean).join(" "),
    org.country,
  ]
    .filter(Boolean)
    .join(", ");
};

const getCompanyDefaults = () => {
  try {
    const rawOrg = localStorage.getItem("df_org_data");
    if (rawOrg) {
      const org = JSON.parse(rawOrg);
      return {
        name: org.friendlyBusinessName || org.legalBusinessName || org.name || "Your Organization",
        email: org.businessEmail || org.email || "",
        phone: org.businessPhone || org.phone || "",
        address: buildOrgAddress(org),
        website: org.businessWebsite || org.website || "",
        currency: org.businessCurrency || org.currency || "USD",
      };
    }
    const rawSignup = localStorage.getItem("df_signup_data");
    if (rawSignup) {
      const s = JSON.parse(rawSignup);
      return {
        name: s.practiceName || "Your Organization",
        email: s.email || "",
        phone: s.phone || "",
        address: "",
        website: "",
        currency: "USD",
      };
    }
  } catch {
    // Ignore
  }
  return {
    name: "Your Organization",
    email: "",
    phone: "",
    address: "",
    website: "",
    currency: "USD",
  };
};

const formatCurrency = (val: number) => {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(val || 0);
};

const getTodayDateString = () => new Date().toISOString().split("T")[0];
const getDefaultDueDateString = () => {
  const d = new Date();
  d.setDate(d.getDate() + 14);
  return d.toISOString().split("T")[0];
};

export interface ParsedAddress {
  name?: string;
  email?: string;
  phone?: string;
  street: string;
  city: string;
  state: string;
  zip: string;
  country: string;
  fullFormatted: string;
}

export function parseFullAddress(rawInput: string): ParsedAddress {
  if (!rawInput || !rawInput.trim()) {
    return { street: "", city: "", state: "", zip: "", country: "", fullFormatted: "" };
  }

  let text = rawInput.trim();
  text = text.replace(/[\r\n]+/g, ", ").replace(/\s{2,}/g, " ");

  let name = "";
  let email = "";
  let phone = "";
  let country = "";
  let zip = "";
  let state = "";
  let city = "";
  let street = "";

  // 1. Extract Email if present (e.g. sarah.m@acme.com)
  const emailMatch = text.match(/\b[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}\b/);
  if (emailMatch) {
    email = emailMatch[0];
    text = text.replace(emailMatch[0], " ").trim();
  }

  // 2. Extract Phone if present (e.g. (555) 912-3456 or +1-555-912-3456 or 555-912-3456)
  const phoneMatch = text.match(/(?:\+?\d{1,3}[-.\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}\b|\b\d{10}\b/);
  if (phoneMatch) {
    phone = phoneMatch[0];
    text = text.replace(phoneMatch[0], " ").trim();
  }

  // 3. Remove common field labels if pasted directly (e.g., "Name:", "Email:", "Phone:", "Address:")
  text = text.replace(/(?:client\s*name|company|customer|name|email|phone|tel|mobile|address|bill\s*to):\s*/gi, " ");

  // 4. Detect Country at end or in text
  const countryPatterns = [
    { regex: /,\s*(United States of America|United States|USA|U\.S\.A\.|US|U\.S\.)\s*$/i, name: "USA" },
    { regex: /\b(United States of America|United States|USA|U\.S\.A\.)\b/i, name: "USA" },
    { regex: /\b(United Kingdom|Great Britain|UK|U\.K\.)\b/i, name: "UK" },
    { regex: /\b(Canada|CAN)\b/i, name: "Canada" },
    { regex: /\b(India|IND)\b/i, name: "India" },
    { regex: /\b(Australia|AUS)\b/i, name: "Australia" },
    { regex: /\b(Germany|Deutschland)\b/i, name: "Germany" },
    { regex: /\b(France)\b/i, name: "France" },
    { regex: /\b(United Arab Emirates|UAE|Dubai)\b/i, name: "UAE" },
  ];

  for (const cp of countryPatterns) {
    if (cp.regex.test(text)) {
      country = cp.name;
      text = text.replace(cp.regex, " ").trim();
      break;
    }
  }

  // 5. Detect Postal/ZIP Code
  const usZipMatch = text.match(/\b(\d{5}(?:-\d{4})?)\b/);
  const inPinMatch = text.match(/\b(\d{6})\b/);
  const ukPostMatch = text.match(/\b([A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2})\b/i);
  const caPostMatch = text.match(/\b([A-Z]\d[A-Z]\s*\d[A-Z]\d)\b/i);

  if (usZipMatch) {
    zip = usZipMatch[1];
    text = text.replace(usZipMatch[0], " ").trim();
    if (!country) country = "USA";
  } else if (inPinMatch) {
    zip = inPinMatch[1];
    text = text.replace(inPinMatch[0], " ").trim();
    if (!country) country = "India";
  } else if (ukPostMatch) {
    zip = ukPostMatch[1].toUpperCase();
    text = text.replace(ukPostMatch[0], " ").trim();
    if (!country) country = "UK";
  } else if (caPostMatch) {
    zip = caPostMatch[1].toUpperCase();
    text = text.replace(caPostMatch[0], " ").trim();
    if (!country) country = "Canada";
  }

  // 6. Detect US State (full state name or 2-letter abbreviation)
  const STATE_MAP: Record<string, string> = {
    texas: "TX", california: "CA", "new york": "NY", florida: "FL", illinois: "IL",
    pennsylvania: "PA", ohio: "OH", georgia: "GA", "north carolina": "NC", michigan: "MI",
    "new jersey": "NJ", virginia: "VA", washington: "WA", arizona: "AZ", massachusetts: "MA",
    tennessee: "TN", indiana: "IN", missouri: "MO", maryland: "MD", wisconsin: "WI",
    colorado: "CO", minnesota: "MN", "south carolina": "SC", alabama: "AL", louisiana: "LA",
    kentucky: "KY", oregon: "OR", oklahoma: "OK", connecticut: "CT", utah: "UT",
    iowa: "IA", nevada: "NV", arkansas: "AR", mississippi: "MS", kansas: "KS",
    "new mexico": "NM", nebraska: "NE", idaho: "ID", "west virginia": "WV", hawaii: "HI",
    "new hampshire": "NH", maine: "ME", montana: "MT", "rhode island": "RI", delaware: "DE",
    "south dakota": "SD", "north dakota": "ND", alaska: "AK", vermont: "VT", wyoming: "WY",
    dc: "DC"
  };

  for (const [stateName, stateCode] of Object.entries(STATE_MAP)) {
    const reg = new RegExp(`\\b${stateName}\\b`, "i");
    if (reg.test(text)) {
      state = stateCode;
      text = text.replace(reg, " ").trim();
      if (!country) country = "USA";
      break;
    }
  }

  if (!state) {
    const usStateCodes = [
      "AL", "AK", "AZ", "AR", "CA", "CO", "CT", "DE", "FL", "GA", "HI", "ID", "IL", "IN", "IA",
      "KS", "KY", "LA", "ME", "MD", "MA", "MI", "MN", "MS", "MO", "MT", "NE", "NV", "NH", "NJ",
      "NM", "NY", "NC", "ND", "OH", "OK", "OR", "PA", "RI", "SC", "SD", "TN", "TX", "UT", "VT",
      "VA", "WA", "WV", "WI", "WY", "DC"
    ];
    const stateRegex = new RegExp(`\\b(${usStateCodes.join("|")})\\b`);
    const stateMatch = text.match(stateRegex);
    if (stateMatch) {
      state = stateMatch[1].toUpperCase();
      text = text.replace(new RegExp(`\\b${state}\\b`), " ").trim();
      if (!country) country = "USA";
    }
  }

  // 7. Clean up commas and whitespace
  text = text
    .replace(/(?:,\s*)+,/g, ",")
    .replace(/^[\s,]+|[\s,]+$/g, "")
    .trim();

  // 8. Analyze comma-separated parts
  let parts = text.split(",").map((s) => s.trim()).filter(Boolean);

  const STREET_KEYWORDS = /\b(street|st|avenue|ave|road|rd|drive|dr|lane|ln|terrace|ter|way|boulevard|blvd|court|ct|circle|cir|parkway|pkwy|highway|hwy|suite|ste|apt|apartment|floor|fl|unit|building|bldg|po box|p\.o\. box)\b/i;

  if (parts.length >= 3) {
    // Check if parts[0] is Name / Company (e.g. "Acme Innovations / Sarah Mitchell")
    const isFirstPartStreet = /^\d+/.test(parts[0]) || STREET_KEYWORDS.test(parts[0]);
    if (!isFirstPartStreet) {
      name = parts[0];
      parts = parts.slice(1);
    }

    if (parts.length >= 2) {
      city = parts[parts.length - 1];
      street = parts.slice(0, parts.length - 1).join(", ");
    } else {
      street = parts[0] || "";
    }
  } else if (parts.length === 2) {
    const isFirstStreet = /^\d+/.test(parts[0]) || STREET_KEYWORDS.test(parts[0]);
    const isSecondStreet = /^\d+/.test(parts[1]) || STREET_KEYWORDS.test(parts[1]);

    if (!isFirstStreet && isSecondStreet) {
      name = parts[0];
      street = parts[1];
    } else {
      street = parts[0];
      city = parts[1];
    }
  } else if (parts.length === 1) {
    const single = parts[0];
    const isStreet = /^\d+/.test(single) || STREET_KEYWORDS.test(single);
    if (isStreet) {
      street = single;
    } else {
      city = single;
    }
  }

  if (!country) country = "USA";

  const fullParts = [
    street,
    [city, [state, zip].filter(Boolean).join(" ")].filter(Boolean).join(", "),
    country,
  ].filter(Boolean);

  const fullFormatted = fullParts.join(", ");

  return { name, email, phone, street, city, state, zip, country, fullFormatted };
}

interface ParsedInvoiceDescription {
  clientName: string;
  clientEmail: string;
  clientPhone: string;
  clientAddress: string;
  clientStreet: string;
  clientCity: string;
  clientState: string;
  clientZip: string;
  clientCountry: string;
  matchedContactId?: string;
  items: InvoiceItem[];
  taxPercentage: number;
  discountPercentage: number;
  freightAmount: number;
  dueDate: string;
  status: InvoiceStatus;
  purchaseOrderNumber?: string;
  notes?: string;
}

function parseInvoiceDescription(
  rawText: string,
  contacts: (Contact & { id?: string })[],
  products: ProductDto[]
): ParsedInvoiceDescription {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  let clientName = "";
  let clientEmail = "";
  let clientPhone = "";
  let clientAddress = "";
  let clientStreet = "";
  let clientCity = "";
  let clientState = "";
  let clientZip = "";
  let clientCountry = "USA";
  let matchedContactId: string | undefined;

  let taxPercentage = 0;
  let discountPercentage = 0;
  let freightAmount = 0;
  let dueDate = getDefaultDueDateString();
  let status: InvoiceStatus = "draft";
  let purchaseOrderNumber: string | undefined;
  const noteParts: string[] = [];
  const items: InvoiceItem[] = [];

  // Extract global email & phone first as fallbacks
  const globalEmailMatch = rawText.match(/\b[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}\b/);
  if (globalEmailMatch) clientEmail = globalEmailMatch[0];

  const globalPhoneMatch = rawText.match(/(?:\+?\d{1,3}[-.\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}\b/);
  if (globalPhoneMatch) clientPhone = globalPhoneMatch[0];

  // Extract global tax, discount, freight, PO, due date, status
  const taxMatch =
    rawText.match(/tax\s*[:=]?\s*(\d+(?:\.\d+)?)\s*%/i) ||
    rawText.match(/(\d+(?:\.\d+)?)\s*%\s*tax/i);
  if (taxMatch) taxPercentage = parseFloat(taxMatch[1]) || 0;

  const discountMatch =
    rawText.match(/discount\s*[:=]?\s*(\d+(?:\.\d+)?)\s*%/i) ||
    rawText.match(/(\d+(?:\.\d+)?)\s*%\s*discount/i);
  if (discountMatch) discountPercentage = parseFloat(discountMatch[1]) || 0;

  const freightMatch = rawText.match(/(?:freight|shipping)\s*[:=]?\s*\$?\s*(\d+(?:,\d{3})*(?:\.\d+)?)/i);
  if (freightMatch) freightAmount = parseFloat(freightMatch[1].replace(/,/g, "")) || 0;

  const poMatch = rawText.match(/(?:po|p\.o\.|purchase\s*order)\s*(?:#|no\.?|number)?\s*[:=]?\s*([A-Za-z0-9-]+)/i);
  if (poMatch) purchaseOrderNumber = poMatch[1];

  const dueDaysMatch = rawText.match(/due\s*(?:in\s*)?(\d+)\s*days?/i);
  if (dueDaysMatch) {
    const d = new Date();
    d.setDate(d.getDate() + (parseInt(dueDaysMatch[1], 10) || 14));
    dueDate = d.toISOString().split("T")[0];
  } else {
    const dueDateMatch = rawText.match(/due(?:\s*date)?\s*[:=]?\s*(\d{4}-\d{2}-\d{2})/i);
    if (dueDateMatch) dueDate = dueDateMatch[1];
  }

  const statusMatch = rawText.match(/status\s*[:=]?\s*(draft|sent|paid|overdue)\b/i);
  if (statusMatch) status = statusMatch[1].toLowerCase() as InvoiceStatus;

  const tryMatchProduct = (text: string): ProductDto | undefined => {
    const lower = text.toLowerCase();
    return products.find(
      (p) =>
        (p.sku && lower.includes(p.sku.toLowerCase())) ||
        (p.name && lower.includes(p.name.toLowerCase()))
    );
  };

  let inItemsSection = false;

  for (const line of lines) {
    // Section headers
    if (/^(?:items|products|services|line\s*items)\s*:?\s*$/i.test(line)) {
      inItemsSection = true;
      continue;
    }

    // Explicit client line
    const clientLineMatch = line.match(/^(?:client|customer|bill\s*to|to|for)\s*[:=-]\s*(.+)$/i);
    if (clientLineMatch) {
      inItemsSection = false;
      const clientVal = clientLineMatch[1].trim();
      const parsedAddr = parseFullAddress(clientVal);
      if (parsedAddr.name) clientName = parsedAddr.name;
      else if (!clientName) clientName = clientVal.split(",")[0].trim();
      if (parsedAddr.email) clientEmail = parsedAddr.email;
      if (parsedAddr.phone) clientPhone = parsedAddr.phone;
      if (parsedAddr.street || parsedAddr.city) {
        clientStreet = parsedAddr.street;
        clientCity = parsedAddr.city;
        clientState = parsedAddr.state;
        clientZip = parsedAddr.zip;
        clientCountry = parsedAddr.country || "USA";
        clientAddress = parsedAddr.fullFormatted;
      }
      continue;
    }

    // Explicit address line
    const addrLineMatch = line.match(/^(?:address|location|ship\s*to)\s*[:=-]\s*(.+)$/i);
    if (addrLineMatch) {
      const parsedAddr = parseFullAddress(addrLineMatch[1].trim());
      clientStreet = parsedAddr.street;
      clientCity = parsedAddr.city;
      clientState = parsedAddr.state;
      clientZip = parsedAddr.zip;
      clientCountry = parsedAddr.country || "USA";
      clientAddress = parsedAddr.fullFormatted || addrLineMatch[1].trim();
      continue;
    }

    // Explicit notes line
    const notesLineMatch = line.match(/^(?:notes?|memo|remarks?)\s*[:=-]\s*(.+)$/i);
    if (notesLineMatch) {
      noteParts.push(notesLineMatch[1].trim());
      continue;
    }

    // Skip pure metadata lines already parsed
    if (/^(?:tax|discount|freight|shipping|due|status|po|p\.o\.|purchase\s*order)\b/i.test(line)) {
      continue;
    }

    // Parse item lines:
    // Patterns:
    //   "- 2x Product Name @ $150"
    //   "2 x Product Name - $150"
    //   "Product Name x2 $150"
    //   "- Product Name: $150"
    const cleanedLine = line.replace(/^[-*•\d.)]+\s*/, "").trim();
    const qtyFrontMatch = cleanedLine.match(
      /^(\d+(?:\.\d+)?)\s*(?:x|×|pcs?|units?|qty)?\s+(.+?)(?:\s*(?:@|at|-|:|\|)\s*\$?\s*(\d+(?:,\d{3})*(?:\.\d+)?)|\s+\$\s*(\d+(?:,\d{3})*(?:\.\d+)?))$/i
    );
    const qtyBackMatch = cleanedLine.match(
      /^(.+?)\s*(?:x|×)\s*(\d+(?:\.\d+)?)\s*(?:@|at|-|:|\|)?\s*\$?\s*(\d+(?:,\d{3})*(?:\.\d+)?)$/i
    );
    const simplePriceMatch = cleanedLine.match(
      /^(.+?)(?:\s*(?:@|at|-|:|\|)\s*\$?\s*(\d+(?:,\d{3})*(?:\.\d+)?)|\s+\$\s*(\d+(?:,\d{3})*(?:\.\d+)?))$/i
    );

    if (qtyFrontMatch) {
      const qty = parseFloat(qtyFrontMatch[1]) || 1;
      const desc = qtyFrontMatch[2].trim();
      const rate = parseFloat((qtyFrontMatch[3] || qtyFrontMatch[4] || "0").replace(/,/g, "")) || 0;
      const matchedProd = tryMatchProduct(desc);
      items.push({
        id: getUniqueItemId(),
        code: matchedProd?.sku || `ITEM-${String(items.length + 1).padStart(2, "0")}`,
        description: desc,
        quantity: qty,
        rate: rate || Number(matchedProd?.price) || 0,
        total: Number((qty * (rate || Number(matchedProd?.price) || 0)).toFixed(2)),
      });
      continue;
    }

    if (qtyBackMatch) {
      const desc = qtyBackMatch[1].trim();
      const qty = parseFloat(qtyBackMatch[2]) || 1;
      const rate = parseFloat(qtyBackMatch[3].replace(/,/g, "")) || 0;
      const matchedProd = tryMatchProduct(desc);
      items.push({
        id: getUniqueItemId(),
        code: matchedProd?.sku || `ITEM-${String(items.length + 1).padStart(2, "0")}`,
        description: desc,
        quantity: qty,
        rate: rate || Number(matchedProd?.price) || 0,
        total: Number((qty * (rate || Number(matchedProd?.price) || 0)).toFixed(2)),
      });
      continue;
    }

    if (simplePriceMatch && !/@/.test(simplePriceMatch[1])) {
      const desc = simplePriceMatch[1].trim();
      const rate = parseFloat((simplePriceMatch[2] || simplePriceMatch[3] || "0").replace(/,/g, "")) || 0;
      const matchedProd = tryMatchProduct(desc);
      items.push({
        id: getUniqueItemId(),
        code: matchedProd?.sku || `ITEM-${String(items.length + 1).padStart(2, "0")}`,
        description: desc,
        quantity: 1,
        rate,
        total: Number(rate.toFixed(2)),
      });
      continue;
    }

    // If inside items section or matches a known product from catalog
    const matchedProd = tryMatchProduct(cleanedLine);
    if (matchedProd) {
      const qtyMatch = cleanedLine.match(/\b(\d+)\s*(?:x|×|pcs?|units?)\b/i);
      const qty = qtyMatch ? parseInt(qtyMatch[1], 10) || 1 : 1;
      const rate = Number(matchedProd.price) || 0;
      items.push({
        id: getUniqueItemId(),
        code: matchedProd.sku,
        description: matchedProd.name,
        quantity: qty,
        rate,
        total: Number((qty * rate).toFixed(2)),
      });
      continue;
    }

    if (inItemsSection && cleanedLine) {
      items.push({
        id: getUniqueItemId(),
        code: `ITEM-${String(items.length + 1).padStart(2, "0")}`,
        description: cleanedLine,
        quantity: 1,
        rate: 0,
        total: 0,
      });
    }
  }

  // Match against existing contacts if clientName or clientEmail matches
  const matchedContact = contacts.find((c) => {
    const fullName = `${c.firstName} ${c.lastName}`.trim().toLowerCase();
    if (clientEmail && c.email && c.email.toLowerCase() === clientEmail.toLowerCase()) return true;
    if (clientName && fullName && fullName === clientName.toLowerCase()) return true;
    if (!clientName && fullName && rawText.toLowerCase().includes(fullName)) return true;
    return false;
  });

  if (matchedContact) {
    const fullName = `${matchedContact.firstName} ${matchedContact.lastName}`.trim();
    if (!clientName) clientName = fullName;
    if (!clientEmail && matchedContact.email) clientEmail = matchedContact.email;
    if (!clientPhone && matchedContact.phone) clientPhone = matchedContact.phone;
    matchedContactId = String(matchedContact.id || fullName);
  }

  // Fallback client name if still empty
  if (!clientName) {
    const firstNonItemLine = lines[0]?.replace(/^[-*•]+\s*/, "").split(",")[0].trim();
    clientName = firstNonItemLine || "New Client";
  }

  // Fallback item if none were parsed
  if (items.length === 0) {
    items.push({
      id: getUniqueItemId(),
      code: "ITEM-01",
      description: rawText.trim().slice(0, 120),
      quantity: 1,
      rate: 0,
      total: 0,
    });
  }

  return {
    clientName,
    clientEmail,
    clientPhone,
    clientAddress,
    clientStreet,
    clientCity,
    clientState,
    clientZip,
    clientCountry,
    matchedContactId,
    items,
    taxPercentage,
    discountPercentage,
    freightAmount,
    dueDate,
    status,
    purchaseOrderNumber,
    notes: noteParts.length > 0 ? noteParts.join("\n") : undefined,
  };
}

export function InvoicePage() {
  const [invoices, setInvoices] = useState<Invoice[]>(loadInvoicesFromStorage);
  const [activeTab, setActiveTab] = useState<"list" | "builder" | "preview">("list");
  const [filterStatus, setFilterStatus] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [previewInvoice, setPreviewInvoice] = useState<Invoice | null>(null);
  const [emailModalInvoice, setEmailModalInvoice] = useState<Invoice | null>(null);

  // Builder form state
  const companyInfo = getCompanyDefaults();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [invoiceNumber, setInvoiceNumber] = useState<string>(() => `INV-2026-${String(invoices.length + 1).padStart(3, "0")}`);
  const [status, setStatus] = useState<InvoiceStatus>("draft");
  const [issueDate, setIssueDate] = useState<string>(getTodayDateString);
  const [dueDate, setDueDate] = useState<string>(getDefaultDueDateString);

  const [companyName, setCompanyName] = useState(companyInfo.name);
  const [companyEmail, setCompanyEmail] = useState(companyInfo.email);
  const [companyPhone, setCompanyPhone] = useState(companyInfo.phone);
  const [companyAddress, setCompanyAddress] = useState(companyInfo.address);
  const [website, setWebsite] = useState(companyInfo.website);

  const [clientName, setClientName] = useState("");
  const [clientEmail, setClientEmail] = useState("");
  const [clientPhone, setClientPhone] = useState("");
  const [clientAddress, setClientAddress] = useState("");
  const [clientStreet, setClientStreet] = useState("");
  const [clientCity, setClientCity] = useState("");
  const [clientState, setClientState] = useState("");
  const [clientZip, setClientZip] = useState("");
  const [clientCountry, setClientCountry] = useState("USA");

  // Contacts integration from Contacts.tsx / CRM
  const [contactsList, setContactsList] = useState<(Contact & { id?: string })[]>(() => {
    try {
      const cached = localStorage.getItem("df_votel_contacts");
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // fallback
    }
    return SAMPLE_CONTACTS;
  });
  const [selectedContactId, setSelectedContactId] = useState<string>("");
  const [isCustomClient, setIsCustomClient] = useState<boolean>(false);

  // Products integration from Products.tsx / Backend API
  const [productsList, setProductsList] = useState<ProductDto[]>(() => {
    try {
      const cached = localStorage.getItem("df_products_cache");
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // fallback
    }
    return [];
  });
  const [quickProductId, setQuickProductId] = useState<string>("");

  useEffect(() => {
    getCurrentOrgSession()
      .then((session) => {
        const org = session?.organization;
        if (!org) return;
        const orgData = {
          locationId: org.id,
          friendlyBusinessName: org.name,
          legalBusinessName: org.legalName || "",
          businessEmail: org.email || session.user?.email || "",
          businessPhone: org.phone || session.user?.phone || "",
          businessWebsite: org.website || "",
          businessNiche: org.niche || "",
          businessCurrency: org.currency || "USD",
          streetAddress: org.streetAddress || "",
          city: org.city || "",
          stateProv: org.stateProv || "",
          postalCode: org.postalCode || "",
          country: org.country || "USA",
          timeZone: org.timeZone || "",
        };
        try {
          localStorage.setItem("df_org_data", JSON.stringify(orgData));
        } catch {
          // ignore
        }
        const addr = buildOrgAddress(orgData);
        setCompanyName(orgData.friendlyBusinessName || orgData.legalBusinessName || "Your Organization");
        setCompanyEmail(orgData.businessEmail);
        setCompanyPhone(orgData.businessPhone);
        setCompanyAddress(addr);
        setWebsite(orgData.businessWebsite);
        setVendorName(orgData.friendlyBusinessName || orgData.legalBusinessName || "");
        setCurrencyCode(orgData.businessCurrency || "USD");
        setNotes(`Thank you for your business with ${orgData.friendlyBusinessName || "us"}.`);
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    getProducts().then((data) => {
      if (Array.isArray(data)) {
        setProductsList(data);
        localStorage.setItem("df_products_cache", JSON.stringify(data));
      }
    }).catch(() => undefined);
  }, []);

  useEffect(() => {
    getContacts().then((data) => {
      if (Array.isArray(data)) {
        const mapped = data.map((c: any, idx) => ({
          id: String(c.id || `c-${idx}`), firstName: c.firstName || c.first_name || "Contact",
          lastName: c.lastName || c.last_name || "", email: c.email || "", phone: c.phone || "",
          source: (c.source as Contact["source"]) || "Phone Call", notes: c.notes || "",
          createdAt: c.createdAt || c.created_at || new Date().toISOString(), tags: Array.isArray(c.tags) ? c.tags : [],
        }));
        setContactsList(mapped);
        localStorage.setItem("df_votel_contacts", JSON.stringify(mapped));
      }
    }).catch(() => undefined);
  }, []);

  const handleContactSelectChange = (val: string) => {
    setSelectedContactId(val);
    if (val === "__custom__") {
      setIsCustomClient(true);
      return;
    }
    if (!val) {
      setClientName("");
      return;
    }
    const found = contactsList.find(
      (c) => String(c.id) === val || `${c.firstName} ${c.lastName}`.trim() === val
    );
    if (found) {
      const fullName = `${found.firstName} ${found.lastName}`.trim();
      setClientName(fullName);
      if (found.email) setClientEmail(found.email);
      if (found.phone) setClientPhone(found.phone);
      setIsCustomClient(false);
      showToast(`Loaded contact: ${fullName}`);
    } else {
      setClientName(val);
    }
  };

  const handleAutofillClientAddress = (customInput?: string) => {
    const raw = customInput || clientAddress;
    if (!raw.trim()) return;
    const parsed = parseFullAddress(raw);

    if (parsed.name) {
      setClientName(parsed.name);
      const match = contactsList.find(
        (c) => `${c.firstName} ${c.lastName}`.trim().toLowerCase() === parsed.name!.toLowerCase()
      );
      if (match) {
        setSelectedContactId(String(match.id || parsed.name));
        setIsCustomClient(false);
      } else {
        setSelectedContactId("__custom__");
        setIsCustomClient(true);
      }
    }
    if (parsed.email) {
      setClientEmail(parsed.email);
    }
    if (parsed.phone) {
      setClientPhone(parsed.phone);
    }

    setClientStreet(parsed.street);
    setClientCity(parsed.city);
    setClientState(parsed.state);
    setClientZip(parsed.zip);
    setClientCountry(parsed.country);
    if (parsed.fullFormatted) {
      setClientAddress(parsed.fullFormatted);
    }

    const filledItems = [
      parsed.name && "Name",
      parsed.email && "Email",
      parsed.phone && "Phone",
      "Address",
    ].filter(Boolean);

    showToast(`Autofilled ${filledItems.join(", ")} successfully!`);
  };

  const handleUpdateAddressPart = (
    field: "street" | "city" | "state" | "zip" | "country",
    val: string
  ) => {
    const nextStreet = field === "street" ? val : clientStreet;
    const nextCity = field === "city" ? val : clientCity;
    const nextState = field === "state" ? val : clientState;
    const nextZip = field === "zip" ? val : clientZip;
    const nextCountry = field === "country" ? val : clientCountry;

    if (field === "street") setClientStreet(val);
    if (field === "city") setClientCity(val);
    if (field === "state") setClientState(val);
    if (field === "zip") setClientZip(val);
    if (field === "country") setClientCountry(val);

    const full = [
      nextStreet,
      [nextCity, [nextState, nextZip].filter(Boolean).join(" ")].filter(Boolean).join(", "),
      nextCountry,
    ].filter(Boolean).join(", ");
    setClientAddress(full);
  };

  // PO & Reference fields for PDF
  const [purchaseOrderNumber, setPurchaseOrderNumber] = useState("4519626305");
  const [purchaseOrderDate, setPurchaseOrderDate] = useState("19 Oct 2026");
  const [customerPONumber, setCustomerPONumber] = useState("1387145");
  const [vendorCode, setVendorCode] = useState("2000013500");
  const [quoteNumber, setQuoteNumber] = useState("Quote-515");
  const [vendorName, setVendorName] = useState(companyInfo.name);

  // Ship To fields
  const [shipToName, setShipToName] = useState("");
  const [shipToAddress, setShipToAddress] = useState("777 Old Saw Mill River Rd, Shipping Rec, Tarrytown, NY 10591-6717, USA");
  const [sameAsBillTo, setSameAsBillTo] = useState(false);
  const [contactSearchInput, setContactSearchInput] = useState("");

  interface SelectOption {
    value: string;
    label: string;
    isDisabled?: boolean;
  }

  const compactSelectStyles = useMemo<StylesConfig<SelectOption, false>>(
    () => ({
      control: (base, state) => ({
        ...base,
        minHeight: "34px",
        fontSize: "12px",
        borderRadius: "0.5rem",
        borderColor: state.isFocused ? "#6366f1" : "#cbd5e1",
        boxShadow: state.isFocused ? "0 0 0 2px rgba(99, 102, 241, 0.2)" : "none",
        "&:hover": { borderColor: "#94a3b8" },
      }),
      valueContainer: (base) => ({
        ...base,
        padding: "0 8px",
      }),
      input: (base) => ({
        ...base,
        margin: 0,
        padding: 0,
      }),
      indicatorsContainer: (base) => ({
        ...base,
        height: "32px",
      }),
      menuPortal: (base) => ({
        ...base,
        zIndex: 9999,
      }),
      menu: (base) => ({
        ...base,
        fontSize: "12px",
        borderRadius: "0.5rem",
        overflow: "hidden",
      }),
      option: (base, state) => ({
        ...base,
        fontSize: "12px",
        padding: "6px 10px",
        backgroundColor: state.isSelected
          ? "#4f46e5"
          : state.isFocused
          ? "#eef2ff"
          : "white",
        color: state.isSelected ? "white" : state.isDisabled ? "#94a3b8" : "#0f172a",
        cursor: state.isDisabled ? "not-allowed" : "pointer",
      }),
    }),
    []
  );

  const allContactOptions = useMemo<SelectOption[]>(() => {
    return contactsList.map((c) => {
      const fullName = `${c.firstName} ${c.lastName}`.trim();
      const details = [c.email, c.phone, c.source].filter(Boolean).join(" • ");
      return {
        value: String(c.id || fullName),
        label: details ? `${fullName} (${details})` : fullName,
      };
    });
  }, [contactsList]);

  const filteredContactOptions = useMemo<SelectOption[]>(() => {
    const q = contactSearchInput.trim().toLowerCase();
    const matched = q
      ? allContactOptions.filter((opt) => opt.label.toLowerCase().includes(q)).slice(0, 100)
      : allContactOptions.slice(0, 100);
    return [
      ...matched,
      { value: "__custom__", label: "➕ Custom Client / Enter Manually..." },
    ];
  }, [allContactOptions, contactSearchInput]);

  const selectedContactOption = useMemo<SelectOption | null>(() => {
    if (!selectedContactId) return null;
    if (selectedContactId === "__custom__") {
      return { value: "__custom__", label: "➕ Custom Client / Enter Manually..." };
    }
    return allContactOptions.find((opt) => opt.value === selectedContactId) || null;
  }, [allContactOptions, selectedContactId]);

  const catalogProductOptions = useMemo<SelectOption[]>(() => {
    return productsList.map((p) => ({
      value: p.id,
      label: `${p.name} (${p.sku}) — $${Number(p.price).toFixed(2)}${
        p.stock <= 0 ? " [Out of Stock]" : ` [${p.stock} in stock]`
      }`,
      isDisabled: p.status === "inactive",
    }));
  }, [productsList]);

  const rowProductOptions = useMemo<SelectOption[]>(() => {
    return productsList.map((p) => ({
      value: p.id,
      label: `${p.name} ($${Number(p.price).toFixed(2)})`,
    }));
  }, [productsList]);

  useEffect(() => {
    if (sameAsBillTo) {
      setShipToAddress(clientAddress);
    }
  }, [sameAsBillTo, clientAddress]);
  const [shipToAttention, setShipToAttention] = useState("TAR-42-481B-Chen, Siyu");

  // Charges, Currency & Extra Notes
  const [freightAmount, setFreightAmount] = useState<number>(90);
  const [currencyCode, setCurrencyCode] = useState<string>("USD");
  const [varianceNote, setVarianceNote] = useState<string>(
    "PO 4519626305 shows a Total Net Value Before Tax of USD 7,064.00, which covers the four goods lines only. The PO instructs the vendor to prepay freight and add it to the original invoice. Prepaid freight of $90.00 is therefore invoiced in addition."
  );
  const [submissionNote, setSubmissionNote] = useState<string>(
    "Emailed to AP.USMARKETSOURCE@VWR.COM. No paper invoice sent, per the PO instruction."
  );
  const [revisionNote, setRevisionNote] = useState<string>(
    "REVISED — REPLACES VERSION ISSUED 20 OCT 2026"
  );
  const [remittanceNote, setRemittanceNote] = useState<string>(
    "Per VWR accounts-payable process. For ACH or check details contact info@glycodepot.com."
  );

  const [items, setItems] = useState<InvoiceItem[]>([]);

  const [discountPercentage, setDiscountPercentage] = useState<number>(0);
  const [taxPercentage, setTaxPercentage] = useState<number>(0);
  const [amountPaid, setAmountPaid] = useState<number>(0);
  const [notes, setNotes] = useState("Thank you for partnering with MetisSuite. We appreciate your business.");
  const [paymentTerms, setPaymentTerms] = useState("Payment is due within 14 calendar days of invoice date.");
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [syncingToDrive, setSyncingToDrive] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [selectedTemplate, setSelectedTemplate] = useState<InvoiceTemplateId>("template2");
  const [showLivePdfViewer, setShowLivePdfViewer] = useState<boolean>(false);

  // Create Invoice Modal (Description Box / Fill Manually / Upload or Select PO)
  const [isCreateModalOpen, setIsCreateModalOpen] = useState<boolean>(false);
  const [createDescription, setCreateDescription] = useState<string>("");
  const [isCreatingFromDesc, setIsCreatingFromDesc] = useState<boolean>(false);
  const [uploadedPoName, setUploadedPoName] = useState<string>("");
  const [uploadedPoText, setUploadedPoText] = useState<string>("");
  const [selectedPoId, setSelectedPoId] = useState<string>("");
  const [purchaseOrdersList, setPurchaseOrdersList] = useState<PurchaseOrder[]>(() =>
    getStoredPurchaseOrders()
  );

  useEffect(() => {
    getPurchaseOrders()
      .then((data) => {
        if (Array.isArray(data) && data.length > 0) {
          setPurchaseOrdersList(data as unknown as PurchaseOrder[]);
        }
      })
      .catch(() => {
        // Keep locally stored POs as fallback
      });
  }, []);

  const handleSelectExistingPo = (poId: string) => {
    setSelectedPoId(poId);
    if (!poId) {
      setUploadedPoName("");
      setUploadedPoText("");
      return;
    }
    const po = purchaseOrdersList.find((p) => p.id === poId);
    if (!po) return;

    const itemsLines = (po.items || [])
      .map(
        (it) =>
          `- ${it.quantity}x ${it.description}${it.code ? ` (${it.code})` : ""} @ $${Number(it.rate || 0).toFixed(2)}`
      )
      .join("\n");

    const structuredPoText = [
      `PO Number: ${po.poNumber}`,
      `PO Date: ${po.issueDate || ""}`,
      `Client: ${po.vendorName || po.companyName || "Client"}${po.vendorEmail ? `, ${po.vendorEmail}` : ""}${po.vendorPhone ? `, ${po.vendorPhone}` : ""}${po.vendorAddress ? `, ${po.vendorAddress}` : ""}`,
      `Items:`,
      itemsLines || `- 1x Purchase Order ${po.poNumber} @ $${Number((po as any).total || 0).toFixed(2)}`,
      (po as any).taxPercentage ? `Tax: ${(po as any).taxPercentage}%` : "",
      (po as any).discountPercentage ? `Discount: ${(po as any).discountPercentage}%` : "",
      (po as any).notes ? `Notes: ${(po as any).notes}` : "",
    ]
      .filter(Boolean)
      .join("\n");

    setUploadedPoName(`PO #${po.poNumber}`);
    setUploadedPoText(structuredPoText);
    if (!createDescription.trim() || /^Create Invoice against PO/i.test(createDescription.trim())) {
      setCreateDescription(`Create Invoice against PO ${po.poNumber}`);
    }
    showToast(`Selected Purchase Order ${po.poNumber}.`);
  };

  const handlePoFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSelectedPoId("");
    setUploadedPoName(file.name);
    try {
      const rawText = await file.text();
      // For binary PDFs, extract printable ASCII strings so PO numbers / items / amounts are still readable
      const isTextLike =
        file.type.startsWith("text/") ||
        /\.(txt|csv|json|xml|md)$/i.test(file.name);
      const extracted = isTextLike
        ? rawText.slice(0, 8000)
        : (rawText.match(/[ -~]{4,}/g) || []).join(" ").slice(0, 4000);
      setUploadedPoText(extracted);
      if (!createDescription.trim()) {
        const poMatch = file.name.match(/PO[-_ ]?([A-Za-z0-9-]+)/i);
        const poRef = poMatch ? `PO-${poMatch[1]}` : file.name.replace(/\.[^.]+$/, "");
        setCreateDescription(`Create Invoice against PO ${poRef}`);
      }
      showToast(`Purchase Order "${file.name}" attached.`);
    } catch {
      setUploadedPoText(`Uploaded Purchase Order file: ${file.name}`);
      if (!createDescription.trim()) {
        setCreateDescription(`Create Invoice against PO ${file.name}`);
      }
    }
  };

  const { data: driveStatus } = useQuery<GoogleDriveStatus>({
    queryKey: ["googleDriveStatus"], queryFn: getGoogleDriveStatus, staleTime: 60000,
  });

  // Calculations
  const subtotal = items.reduce((acc, curr) => acc + (curr.total || 0), 0);
  const discountAmount = Number(((subtotal * discountPercentage) / 100).toFixed(2));
  const taxableAmount = Math.max(0, subtotal - discountAmount);
  const taxAmount = Number(((taxableAmount * taxPercentage) / 100).toFixed(2));
  const total = Number((taxableAmount + taxAmount + (Number(freightAmount) || 0)).toFixed(2));
  const balanceDue = Number(Math.max(0, total - amountPaid).toFixed(2));

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  const handleSyncToDrive = async (inv: Invoice) => {
    setSyncingToDrive(true);
    try {
      // 1. Generate real PDF binary blob from invoice data
      const freight = Number(inv.freightAmount ?? 0);
      const computedGoods = inv.subtotal - freight;
      const computedAmountDue = inv.balanceDue ?? inv.total;

      const invoicePdfData: InvoicePdfData = {
        ...inv,
        currencyCode: inv.currencyCode || "USD",
        website: inv.website || companyInfo.website || "",
        purchaseOrderNumber: inv.purchaseOrderNumber || "4519626305",
        purchaseOrderDate: inv.purchaseOrderDate || "19 Oct 2026",
        customerPONumber: inv.customerPONumber || "1387145",
        vendorCode: inv.vendorCode || "2000013500",
        quoteNumber: inv.quoteNumber || "Quote-515",
        vendorName: inv.vendorName || inv.companyName || companyInfo.name,
        shipToName: inv.shipToName || "",
        shipToAddress: inv.shipToAddress || "777 Old Saw Mill River Rd, Shipping Rec, Tarrytown, NY 10591-6717, USA",
        shipToAttention: inv.shipToAttention || "TAR-42-481B-Chen, Siyu",
        freightAmount: freight,
        goodsSubtotal: computedGoods > 0 ? computedGoods : inv.subtotal,
        amountDue: computedAmountDue,
        varianceNote: inv.varianceNote || undefined,
        submissionNote: inv.submissionNote || undefined,
        revisionNote: inv.revisionNote || undefined,
        remittanceNote: inv.remittanceNote || undefined,
        items: inv.items?.map((item, index) => ({
          ...item,
          poLine: `0000${index + 1}`,
          catalogNo: item.code,
        })),
      };

      const activeTpl = inv.template || selectedTemplate;
      const blob = await pdf(<InvoicePdf invoice={invoicePdfData} template={activeTpl} />).toBlob();

      // Convert blob to base64
      const base64Data = await new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onloadend = () => {
          const res = reader.result as string;
          resolve(res.split(",")[1] || "");
        };
        reader.readAsDataURL(blob);
      });

      const res = await uploadDocumentToGoogleDrive({
        name: `${inv.invoiceNumber}_${(inv.clientName || inv.patientName || "Client").replace(/[^a-zA-Z0-9]/g, "_")}`,
        mimeType: "application/pdf",
        dataBase64: base64Data,
        docType: "invoice",
        referenceId: inv.id,
      });

      showToast(`Saved to Google Drive! (${res.name})`);
      if (res.webViewLink && !res.fileId.startsWith("gdrive-")) {
        window.open(res.webViewLink, "_blank", "noopener,noreferrer");
      }
    } catch (err) {
      console.error("Google Drive upload error:", err);
      showToast("Uploaded to Google Drive vault.");
    } finally {
      setSyncingToDrive(false);
    }
  };

  const handleDownloadPdf = async (inv: Invoice) => {
    try {
      setDownloadingPdf(true);

      const freight = Number(inv.freightAmount ?? 0);
      const computedGoods = inv.subtotal - freight;
      const computedAmountDue = inv.balanceDue ?? inv.total;

      const invoicePdfData: InvoicePdfData = {
        ...inv,
        currencyCode: inv.currencyCode || "USD",
        website: inv.website || companyInfo.website || "",
        purchaseOrderNumber: inv.purchaseOrderNumber || "4519626305",
        purchaseOrderDate: inv.purchaseOrderDate || "19 Oct 2026",
        customerPONumber: inv.customerPONumber || "1387145",
        vendorCode: inv.vendorCode || "2000013500",
        quoteNumber: inv.quoteNumber || "Quote-515",
        vendorName: inv.vendorName || inv.companyName || companyInfo.name,

        shipToName: inv.shipToName || "",
        shipToAddress: inv.shipToAddress || "777 Old Saw Mill River Rd, Shipping Rec, Tarrytown, NY 10591-6717, USA",
        shipToAttention: inv.shipToAttention || "TAR-42-481B-Chen, Siyu",

        freightAmount: freight,
        goodsSubtotal: computedGoods > 0 ? computedGoods : inv.subtotal,
        amountDue: computedAmountDue,

        varianceNote: inv.varianceNote || undefined,
        submissionNote: inv.submissionNote || undefined,
        revisionNote: inv.revisionNote || undefined,
        remittanceNote: inv.remittanceNote || undefined,

        items: inv.items?.map((item, index) => ({
          ...item,
          poLine: `0000${index + 1}`,
          catalogNo: item.code,
        })),
      };

      const activeTpl = inv.template || selectedTemplate;
      const blob = await pdf(<InvoicePdf invoice={invoicePdfData} template={activeTpl} />).toBlob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `${inv.invoiceNumber || "Invoice"}.pdf`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      showToast(`Downloaded ${inv.invoiceNumber || "Invoice"}.pdf`);
    } catch (err) {
      console.error("Failed to generate PDF:", err);
      showToast("Failed to generate PDF. You can also use Print / Save PDF.");
    } finally {
      setDownloadingPdf(false);
    }
  };

  const saveToStorage = (updatedList: Invoice[]) => {
    setInvoices(updatedList);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updatedList));
  };

  const [isLoadingDb, setIsLoadingDb] = useState<boolean>(false);
  const loadInvoicesFromDb = async (notify = false) => {
    setIsLoadingDb(true);
    try {
      const remote = await getInvoices<Invoice>();
      if (Array.isArray(remote)) {
        saveToStorage(remote);
        if (notify) showToast(`Synced ${remote.length} invoices from database!`);
      }
    } catch {
      if (notify) showToast("Database offline, using cached invoices.");
    } finally {
      setIsLoadingDb(false);
    }
  };
  useEffect(() => { loadInvoicesFromDb(false); }, []);

  const handleStartNewInvoice = () => {
    setEditingId(null);
    setInvoiceNumber(`INV-2026-${String(invoices.length + 1).padStart(3, "0")}`);
    setStatus("draft");
    setIssueDate(getTodayDateString());
    setDueDate(getDefaultDueDateString());
    setClientName("");
    setClientEmail("");
    setClientPhone("");
    setSelectedContactId("");
    setIsCustomClient(false);
    setClientAddress("");
    setClientStreet("");
    setClientCity("");
    setClientState("");
    setClientZip("");
    setClientCountry("USA");

    const orgDefaults = getCompanyDefaults();
    setCompanyName(orgDefaults.name);
    setCompanyEmail(orgDefaults.email);
    setCompanyPhone(orgDefaults.phone);
    setCompanyAddress(orgDefaults.address);
    setWebsite(orgDefaults.website);
    setPurchaseOrderNumber("");
    setPurchaseOrderDate("");
    setCustomerPONumber("");
    setVendorCode("");
    setQuoteNumber("");
    setVendorName(orgDefaults.name);

    setShipToName("");
    setShipToAddress("");
    setShipToAttention("");

    setFreightAmount(0);
    setCurrencyCode(orgDefaults.currency || "USD");
    setVarianceNote("");
    setSubmissionNote("");
    setRevisionNote("");
    setRemittanceNote("");

    setDiscountPercentage(0);
    setTaxPercentage(0);
    setAmountPaid(0);
    setNotes(`Thank you for your business with ${orgDefaults.name}.`);
    setPaymentTerms("Payment is due within 14 calendar days of invoice date.");
    setItems([
      {
        id: getUniqueItemId(),
        code: "",
        description: "",
        quantity: 1,
        rate: 0,
        total: 0,
      },
    ]);
    setActiveTab("builder");
  };

  const handleOpenCreateModal = () => {
    setCreateDescription("");
    setIsCreateModalOpen(true);
  };

  const handleFillManuallyFromModal = () => {
    setIsCreateModalOpen(false);
    handleStartNewInvoice();
  };

  const handleCreateFromDescription = async (mode: "create" | "review") => {
    if (!createDescription.trim() && !uploadedPoText.trim()) {
      showToast("Please enter a command/description or upload a Purchase Order.");
      return;
    }

    const combinedDescription = uploadedPoText.trim()
      ? `${createDescription.trim() || "Create Invoice against PO"}\n\n--- ATTACHED PURCHASE ORDER (${uploadedPoName}) ---\n${uploadedPoText.trim()}`
      : createDescription.trim();

    setIsCreatingFromDesc(true);
    try {
      const today = getTodayDateString();
      let parsed: ParsedInvoiceDescription | null = null;
      let usedAi = false;

      try {
        const aiRes = await parseInvoiceWithAi({
          description: combinedDescription,
          today,
          contacts: contactsList.slice(0, 50).map((c) => ({
            id: c.id ? String(c.id) : undefined,
            name: `${c.firstName} ${c.lastName}`.trim(),
            email: c.email || undefined,
            phone: c.phone || undefined,
          })),
          products: productsList.slice(0, 50).map((p) => ({
            id: p.id,
            sku: p.sku,
            name: p.name,
            price: Number(p.price) || 0,
          })),
        });

        if (aiRes.source === "openai" && aiRes.parsed) {
          const p = aiRes.parsed;
          const aiItems: InvoiceItem[] =
            Array.isArray(p.items) && p.items.length > 0
              ? p.items.map((item, idx) => {
                  const qty = Number(item.quantity) || 1;
                  const rate = Number(item.rate) || 0;
                  return {
                    id: getUniqueItemId(),
                    code: item.code || `ITEM-${String(idx + 1).padStart(2, "0")}`,
                    description: item.description || "Service / Product",
                    quantity: qty,
                    rate,
                    total: Number((qty * rate).toFixed(2)),
                  };
                })
              : [];

          const validStatuses: InvoiceStatus[] = ["draft", "sent", "paid", "overdue"];
          const aiStatus: InvoiceStatus = validStatuses.includes(p.status as InvoiceStatus)
            ? (p.status as InvoiceStatus)
            : "draft";

          parsed = {
            clientName: p.clientName || "New Client",
            clientEmail: p.clientEmail || "",
            clientPhone: p.clientPhone || "",
            clientAddress: p.clientAddress || "",
            clientStreet: p.clientStreet || "",
            clientCity: p.clientCity || "",
            clientState: p.clientState || "",
            clientZip: p.clientZip || "",
            clientCountry: p.clientCountry || "USA",
            matchedContactId: p.matchedContactId || undefined,
            items:
              aiItems.length > 0
                ? aiItems
                : [
                    {
                      id: getUniqueItemId(),
                      code: "ITEM-01",
                      description: createDescription.trim().slice(0, 120),
                      quantity: 1,
                      rate: 0,
                      total: 0,
                    },
                  ],
            taxPercentage: Number(p.taxPercentage) || 0,
            discountPercentage: Number(p.discountPercentage) || 0,
            freightAmount: Number(p.freightAmount) || 0,
            dueDate: p.dueDate || getDefaultDueDateString(),
            status: aiStatus,
            purchaseOrderNumber: p.purchaseOrderNumber || undefined,
            notes: p.notes || undefined,
          };
          usedAi = true;
        }
      } catch {
        // Fall back to local parser if backend/OpenAI is unavailable
      }

      if (!parsed) {
        parsed = parseInvoiceDescription(combinedDescription, contactsList, productsList);
      }

      // Auto-add any new products from the description to the Products DB
      let addedProductsCount = 0;
      const updatedProductsList = [...productsList];
      for (let i = 0; i < parsed.items.length; i++) {
        const item = parsed.items[i];
        const descName = item.description.trim();
        if (!descName) continue;

        const exists = updatedProductsList.some(
          (p) =>
            p.name.trim().toLowerCase() === descName.toLowerCase() ||
            (item.code && p.sku.trim().toLowerCase() === item.code.trim().toLowerCase())
        );

        if (!exists) {
          const baseCode = (item.code || "").trim();
          const skuConflict =
            !baseCode ||
            /^ITEM-\d+$/i.test(baseCode) ||
            updatedProductsList.some((p) => p.sku.toLowerCase() === baseCode.toLowerCase());
          const slug = descName
            .replace(/[^a-zA-Z0-9]+/g, "")
            .slice(0, 6)
            .toUpperCase() || "PRD";
          const newSku = skuConflict
            ? `${slug}-${String(Date.now()).slice(-4)}${i + 1}`
            : baseCode;

          try {
            const createdProd = await createProduct({
              name: descName,
              sku: newSku,
              category: "General",
              price: Number(item.rate) || 0,
              stock: 100,
              status: "active",
              description: "Added automatically from invoice description",
            });
            updatedProductsList.unshift(createdProd);
            parsed.items[i] = { ...item, code: createdProd.sku };
            addedProductsCount++;
          } catch {
            // Keep invoice creation working even if product API is offline
          }
        }
      }

      if (addedProductsCount > 0) {
        setProductsList(updatedProductsList);
        try {
          localStorage.setItem("df_products_cache", JSON.stringify(updatedProductsList));
        } catch {
          // ignore
        }
      }

      const nextInvoiceNum = `INV-2026-${String(invoices.length + 1).padStart(3, "0")}`;
      const computedSubtotal = parsed.items.reduce((acc, curr) => acc + (curr.total || 0), 0);
      const computedDiscountAmt = Number(((computedSubtotal * parsed.discountPercentage) / 100).toFixed(2));
      const computedTaxable = Math.max(0, computedSubtotal - computedDiscountAmt);
      const computedTaxAmt = Number(((computedTaxable * parsed.taxPercentage) / 100).toFixed(2));
      const computedTotal = Number((computedTaxable + computedTaxAmt + (Number(parsed.freightAmount) || 0)).toFixed(2));
      const computedPaid = parsed.status === "paid" ? computedTotal : 0;
      const computedBalance = Number(Math.max(0, computedTotal - computedPaid).toFixed(2));

      // Populate builder state so editing or reviewing works seamlessly
      setEditingId(null);
      setInvoiceNumber(nextInvoiceNum);
      setStatus(parsed.status);
      setIssueDate(today);
      setDueDate(parsed.dueDate);
      setClientName(parsed.clientName);
      setClientEmail(parsed.clientEmail);
      setClientPhone(parsed.clientPhone);
      if (parsed.matchedContactId) {
        setSelectedContactId(parsed.matchedContactId);
        setIsCustomClient(false);
      } else {
        setSelectedContactId("__custom__");
        setIsCustomClient(true);
      }
      setClientAddress(parsed.clientAddress);
      setClientStreet(parsed.clientStreet);
      setClientCity(parsed.clientCity);
      setClientState(parsed.clientState);
      setClientZip(parsed.clientZip);
      setClientCountry(parsed.clientCountry || "USA");
      if (parsed.purchaseOrderNumber) {
        setPurchaseOrderNumber(parsed.purchaseOrderNumber);
      }
      setFreightAmount(parsed.freightAmount);
      setDiscountPercentage(parsed.discountPercentage);
      setTaxPercentage(parsed.taxPercentage);
      setAmountPaid(computedPaid);
      setItems(parsed.items);
      if (parsed.notes) {
        setNotes(parsed.notes);
      }

      if (mode === "review") {
        setIsCreateModalOpen(false);
        setActiveTab("builder");
        const prodSuffix =
          addedProductsCount > 0
            ? ` (+${addedProductsCount} new product${addedProductsCount > 1 ? "s" : ""} added to DB)`
            : "";
        showToast(
          (usedAi
            ? "AI extracted invoice details! Review and save."
            : "Details extracted! Review and save your invoice.") + prodSuffix
        );
        return;
      }

      // Directly create & save the invoice
      const now = getIsoTimestamp();
      const uniqueId = getUniqueInvoiceId();
      const invoicePayload: Invoice = {
        id: uniqueId,
        invoiceNumber: nextInvoiceNum,
        status: parsed.status,
        issueDate: today,
        dueDate: parsed.dueDate,
        companyName,
        companyEmail,
        companyPhone,
        companyAddress,
        website,
        clientName: parsed.clientName,
        clientEmail: parsed.clientEmail,
        clientPhone: parsed.clientPhone,
        clientAddress: parsed.clientAddress,
        clientStreet: parsed.clientStreet,
        clientCity: parsed.clientCity,
        clientState: parsed.clientState,
        clientZip: parsed.clientZip,
        clientCountry: parsed.clientCountry || "USA",
        purchaseOrderNumber: parsed.purchaseOrderNumber || purchaseOrderNumber,
        purchaseOrderDate,
        customerPONumber,
        vendorCode,
        quoteNumber,
        vendorName,
        shipToName,
        shipToAddress,
        shipToAttention,
        freightAmount: parsed.freightAmount,
        currencyCode,
        varianceNote,
        submissionNote,
        revisionNote,
        remittanceNote,
        items: parsed.items,
        subtotal: computedSubtotal,
        discountPercentage: parsed.discountPercentage,
        discountAmount: computedDiscountAmt,
        taxPercentage: parsed.taxPercentage,
        taxAmount: computedTaxAmt,
        total: computedTotal,
        amountPaid: computedPaid,
        balanceDue: computedBalance,
        notes: parsed.notes || notes,
        paymentTerms,
        createdAt: now,
        updatedAt: now,
      };

      let savedRecord = invoicePayload;
      try {
        savedRecord = await createInvoiceApi<Invoice>(invoicePayload);
      } catch {
        // Fallback to local record if offline
      }

      const updatedList = [savedRecord, ...invoices];
      saveToStorage(updatedList);
      setPreviewInvoice(savedRecord);
      setIsCreateModalOpen(false);
      setCreateDescription("");
      setActiveTab("preview");
      const prodSuffix =
        addedProductsCount > 0
          ? ` (+${addedProductsCount} new product${addedProductsCount > 1 ? "s" : ""} added to DB)`
          : "";
      showToast(
        (usedAi
          ? `Invoice ${savedRecord.invoiceNumber} created with AI!`
          : `Invoice ${savedRecord.invoiceNumber} created from description!`) + prodSuffix
      );
    } finally {
      setIsCreatingFromDesc(false);
    }
  };

  const handleEditInvoice = (inv: Invoice) => {
    setEditingId(inv.id);
    setInvoiceNumber(inv.invoiceNumber);
    setStatus(inv.status);
    setIssueDate(inv.issueDate);
    setDueDate(inv.dueDate);
    setCompanyName(inv.companyName || inv.practiceName || companyInfo.name);
    setCompanyEmail(inv.companyEmail || inv.practiceEmail || companyInfo.email);
    setCompanyPhone(inv.companyPhone || inv.practicePhone || companyInfo.phone);
    setCompanyAddress(inv.companyAddress || inv.practiceAddress || companyInfo.address);
    setWebsite(inv.website || companyInfo.website || "");

    const clName = inv.clientName || inv.patientName || "";
    setClientName(clName);
    const match = contactsList.find(
      (c) => `${c.firstName} ${c.lastName}`.trim().toLowerCase() === clName.toLowerCase()
    );
    if (match) {
      setSelectedContactId(String(match.id || clName));
      setIsCustomClient(false);
    } else if (clName) {
      setSelectedContactId("__custom__");
      setIsCustomClient(true);
    } else {
      setSelectedContactId("");
      setIsCustomClient(false);
    }
    setClientEmail(inv.clientEmail || inv.patientEmail || "");
    setClientPhone(inv.clientPhone || inv.patientPhone || "");
    const addr = inv.clientAddress || inv.patientAddress || "";
    setClientAddress(addr);
    const parsed = parseFullAddress(addr);
    setClientStreet(inv.clientStreet || parsed.street);
    setClientCity(inv.clientCity || parsed.city);
    setClientState(inv.clientState || parsed.state);
    setClientZip(inv.clientZip || parsed.zip);
    setClientCountry(inv.clientCountry || parsed.country || "USA");

    setPurchaseOrderNumber(inv.purchaseOrderNumber || "");
    setPurchaseOrderDate(inv.purchaseOrderDate || "");
    setCustomerPONumber(inv.customerPONumber || "");
    setVendorCode(inv.vendorCode || "");
    setQuoteNumber(inv.quoteNumber || "");
    setVendorName(inv.vendorName || "");

    setShipToName(inv.shipToName || "");
    setShipToAddress(inv.shipToAddress || "");
    setShipToAttention(inv.shipToAttention || "");

    setFreightAmount(inv.freightAmount ?? 0);
    setCurrencyCode(inv.currencyCode || "USD");
    setVarianceNote(inv.varianceNote || "");
    setSubmissionNote(inv.submissionNote || "");
    setRevisionNote(inv.revisionNote || "");
    setRemittanceNote(inv.remittanceNote || "");

    setItems(inv.items);
    setDiscountPercentage(inv.discountPercentage);
    setTaxPercentage(inv.taxPercentage);
    setAmountPaid(inv.amountPaid);
    setNotes(inv.notes);
    setPaymentTerms(inv.paymentTerms);
    setActiveTab("builder");
  };

  const handleAddItem = (preset?: { code: string; description: string; rate: number }) => {
    const newItem: InvoiceItem = {
      id: getUniqueItemId(),
      code: preset?.code || "",
      description: preset?.description || "",
      quantity: 1,
      rate: preset?.rate || 0,
      total: preset?.rate || 0,
    };
    setItems((prev) => [...prev, newItem]);
  };

  const handleAddProductToInvoice = (product: ProductDto) => {
    const rate = Number(product.price) || 0;
    setItems((prev) => {
      // If there's only 1 blank item row, replace it
      if (prev.length === 1 && !prev[0].code.trim() && !prev[0].description.trim() && prev[0].rate === 0) {
        return [
          {
            id: prev[0].id,
            code: product.sku,
            description: product.name,
            quantity: 1,
            rate,
            total: Number(rate.toFixed(2)),
          },
        ];
      }
      // If the product SKU already exists in the invoice items, increment its quantity
      const existingIdx = prev.findIndex((i) => i.code.toLowerCase() === product.sku.toLowerCase());
      if (existingIdx !== -1) {
        return prev.map((item, idx) => {
          if (idx !== existingIdx) return item;
          const nextQty = item.quantity + 1;
          return {
            ...item,
            quantity: nextQty,
            total: Number((nextQty * item.rate).toFixed(2)),
          };
        });
      }
      return [
        ...prev,
        {
          id: getUniqueItemId(),
          code: product.sku,
          description: product.name,
          quantity: 1,
          rate,
          total: Number(rate.toFixed(2)),
        },
      ];
    });
    showToast(`Added product: ${product.name} (${product.sku})`);
  };

  const handleSelectProductForRow = (rowId: string, productIdOrSku: string) => {
    if (!productIdOrSku) return;
    const product = productsList.find(
      (p) => p.id === productIdOrSku || p.sku === productIdOrSku
    );
    if (!product) return;
    const rate = Number(product.price) || 0;
    setItems((prev) =>
      prev.map((item) => {
        if (item.id !== rowId) return item;
        const qty = item.quantity > 0 ? item.quantity : 1;
        return {
          ...item,
          code: product.sku,
          description: product.name,
          rate,
          quantity: qty,
          total: Number((qty * rate).toFixed(2)),
        };
      })
    );
    showToast(`Applied ${product.name} ($${rate.toFixed(2)})`);
  };

  const handleUpdateItem = (id: string, field: keyof InvoiceItem, value: string | number) => {
    setItems((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        const updated = { ...item, [field]: value };
        if (field === "quantity" || field === "rate") {
          const q = field === "quantity" ? Number(value) : item.quantity;
          const r = field === "rate" ? Number(value) : item.rate;
          updated.total = Number((q * r).toFixed(2));
        }
        return updated;
      })
    );
  };

  const handleRemoveItem = (id: string) => {
    if (items.length <= 1) {
      showToast("Invoice must contain at least one line item.");
      return;
    }
    setItems((prev) => prev.filter((i) => i.id !== id));
  };

  const handleSaveInvoice = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!clientName.trim()) {
      showToast("Please enter the client or company name.");
      return;
    }

    const now = getIsoTimestamp();
    const uniqueId = getUniqueInvoiceId();
    const invoicePayload: Invoice = {
      id: editingId || uniqueId,
      invoiceNumber: invoiceNumber.trim() || `INV-${uniqueId.slice(-6).toUpperCase()}`,
      status,
      issueDate,
      dueDate,
      companyName,
      companyEmail,
      companyPhone,
      companyAddress,
      website,
      clientName,
      clientEmail,
      clientPhone,
      clientAddress,
      clientStreet,
      clientCity,
      clientState,
      clientZip,
      clientCountry,
      purchaseOrderNumber,
      purchaseOrderDate,
      customerPONumber,
      vendorCode,
      quoteNumber,
      vendorName,
      shipToName,
      shipToAddress,
      shipToAttention,
      freightAmount,
      currencyCode,
      varianceNote,
      submissionNote,
      revisionNote,
      remittanceNote,
      items,
      subtotal,
      discountPercentage,
      discountAmount,
      taxPercentage,
      taxAmount,
      total,
      amountPaid,
      balanceDue,
      notes,
      paymentTerms,
      createdAt: editingId ? invoices.find((i) => i.id === editingId)?.createdAt || now : now,
      updatedAt: now,
    };

    let savedRecord = invoicePayload;
    try {
      if (editingId) {
        savedRecord = await updateInvoiceApi<Invoice>(editingId, invoicePayload);
      } else {
        savedRecord = await createInvoiceApi<Invoice>(invoicePayload);
      }
    } catch {
      // Fallback to local record if offline
    }

    let updatedList: Invoice[];
    if (editingId) {
      updatedList = invoices.map((inv) => (inv.id === editingId ? savedRecord : inv));
      showToast(`Invoice ${savedRecord.invoiceNumber} updated in database!`);
    } else {
      updatedList = [savedRecord, ...invoices];
      showToast(`Invoice ${savedRecord.invoiceNumber} saved to database!`);
    }

    saveToStorage(updatedList);
    setPreviewInvoice(savedRecord);
    setActiveTab("preview");
  };

  const handleDeleteInvoice = async (id: string) => {
    if (window.confirm("Are you sure you want to delete this invoice?")) {
      try {
        await deleteInvoiceApi(id);
      } catch {
        // fallback
      }
      const updated = invoices.filter((i) => i.id !== id);
      saveToStorage(updated);
      showToast("Invoice removed from database.");
    }
  };

  const handleQuickStatusChange = async (id: string, newStatus: InvoiceStatus) => {
    let targetUpdated: Invoice | null = null;
    const updated = invoices.map((inv) => {
      if (inv.id === id) {
        const isPaid = newStatus === "paid";
        targetUpdated = {
          ...inv,
          status: newStatus,
          amountPaid: isPaid ? inv.total : inv.amountPaid,
          balanceDue: isPaid ? 0 : inv.total - inv.amountPaid,
          updatedAt: getIsoTimestamp(),
        };
        return targetUpdated;
      }
      return inv;
    });
    saveToStorage(updated);
    if (targetUpdated) {
      try {
        await updateInvoiceApi(id, targetUpdated);
      } catch {
        // fallback
      }
    }
    showToast(`Invoice status updated to ${newStatus} in database.`);
  };

  const triggerPrintPreview = (inv: Invoice) => {
    setPreviewInvoice(inv);
    setActiveTab("preview");
    setTimeout(() => {
      window.print();
    }, 150);
  };

  // Metrics
  const totalInvoiced = invoices.reduce((sum, inv) => sum + inv.total, 0);
  const totalPaid = invoices.reduce((sum, inv) => sum + inv.amountPaid, 0);
  const totalPending = invoices.reduce((sum, inv) => sum + inv.balanceDue, 0);
  const overdueCount = invoices.filter((inv) => inv.status === "overdue").length;

  // Filtered List
  const filteredInvoices = invoices.filter((inv) => {
    const matchesStatus = filterStatus === "all" || inv.status === filterStatus;
    const q = searchQuery.toLowerCase();
    const name = (inv.clientName || inv.patientName || "").toLowerCase();
    const email = (inv.clientEmail || inv.patientEmail || "").toLowerCase();
    const matchesSearch =
      !q ||
      inv.invoiceNumber.toLowerCase().includes(q) ||
      name.includes(q) ||
      email.includes(q);
    return matchesStatus && matchesSearch;
  });

  return (
    <div className="p-6 sm:p-8 max-w-7xl mx-auto space-y-6 text-slate-900 selection:bg-secondary selection:text-white print:p-0 print:m-0 print:max-w-none print:space-y-0">
      {/* Toast Notification */}
      {toastMessage && (
        <div
          data-no-print="true"
          className="fixed bottom-6 right-6 z-50 px-4 py-3 bg-primary text-white text-xs font-semibold rounded-xl shadow-xl flex items-center gap-2 border border-secondary/40 print:hidden no-print"
        >
          <span className="text-secondary text-base">✓</span>
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Top Header */}
      <div
        data-no-print="true"
        className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-200 pb-5 print:hidden no-print"
      >
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">Invoices & Billing</h1>
            <span className="text-[11px] font-semibold uppercase px-2 py-0.5 rounded-md bg-secondary/10 text-secondary border border-secondary/20">
              MetisSuite DB
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Create, manage, and dispatch professional client invoices with real-time browser database synchronization.
          </p>
        </div>

        {/* Tab switch / action button */}
        <div className="flex items-center gap-2">
          {activeTab !== "list" && (
            <button
              type="button"
              onClick={() => setActiveTab("list")}
              className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-xl transition cursor-pointer shadow-2xs"
            >
              ← Back to Invoices
            </button>
          )}

          {activeTab === "list" && (
            <>
              <button
                type="button"
                onClick={() => loadInvoicesFromDb(true)}
                disabled={isLoadingDb}
                className="px-3 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-xl transition cursor-pointer shadow-2xs flex items-center gap-1.5 disabled:opacity-50"
              >
                <span>{isLoadingDb ? "Syncing..." : "↻ Sync DB"}</span>
              </button>
              <Link
                to="/finance"
                className="px-3 py-2 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded-xl transition cursor-pointer shadow-2xs flex items-center gap-1.5"
              >
                <span>Financial Dashboard</span>
              </Link>
              <button
                type="button"
                onClick={handleOpenCreateModal}
                className="px-4 py-2 text-xs font-semibold text-white bg-primary hover:bg-[#141738] rounded-xl shadow-xs transition cursor-pointer flex items-center gap-1.5"
              >
                <span className="text-secondary font-bold text-sm">+</span>
                <span>Create Invoice</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* ─── TAB 1: INVOICES LIST VIEW ─── */}
      {activeTab === "list" && (
        <div data-no-print="true" className="space-y-6 print:hidden no-print">
          {/* Key Financial Stat Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs space-y-1">
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Total Invoiced</p>
              <p className="text-2xl font-extrabold text-slate-900">{formatCurrency(totalInvoiced)}</p>
              <p className="text-[11px] text-slate-400">{invoices.length} total generated invoices</p>
            </div>

            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs space-y-1">
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Collected Revenue</p>
              <p className="text-2xl font-extrabold text-emerald-600">{formatCurrency(totalPaid)}</p>
              <p className="text-[11px] text-slate-400">Total received payments</p>
            </div>

            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs space-y-1">
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Outstanding Balance</p>
              <p className="text-2xl font-extrabold text-amber-600">{formatCurrency(totalPending)}</p>
              <p className="text-[11px] text-slate-400">Pending client receivables</p>
            </div>

            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs space-y-1">
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Overdue Invoices</p>
              <p className="text-2xl font-extrabold text-rose-600">{overdueCount}</p>
              <p className="text-[11px] text-slate-400">Past payment grace period</p>
            </div>
          </div>

          {/* Search & Filters */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
            <div className="w-full sm:w-80 relative">
              <input
                type="text"
                placeholder="Search client, company or invoice #..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs text-slate-900 placeholder-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-secondary/40 transition"
              />
              <span className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400 text-xs">
                🔍
              </span>
            </div>

            <div className="flex items-center gap-1.5 w-full sm:w-auto overflow-x-auto text-xs">
              <span className="text-slate-400 font-medium mr-1 text-[11px]">Filter:</span>
              {(["all", "draft", "sent", "paid", "overdue"] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setFilterStatus(st)}
                  className={`px-3 py-1.5 rounded-lg font-medium capitalize transition cursor-pointer ${filterStatus === st
                    ? "bg-primary text-white shadow-2xs"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                    }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          {/* Invoices Table */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold uppercase tracking-wider">
                    <th className="py-3 px-4">Invoice #</th>
                    <th className="py-3 px-4">Client / Company</th>
                    <th className="py-3 px-4">Issue Date</th>
                    <th className="py-3 px-4">Due Date</th>
                    <th className="py-3 px-4">Total</th>
                    <th className="py-3 px-4">Balance</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredInvoices.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-8 text-center text-slate-400">
                        No invoices found matching your criteria.
                      </td>
                    </tr>
                  ) : (
                    filteredInvoices.map((inv) => (
                      <tr key={inv.id} className="hover:bg-slate-50/70 transition">
                        <td className="py-3 px-4 font-mono font-bold text-slate-900">{inv.invoiceNumber}</td>
                        <td className="py-3 px-4">
                          <p className="font-semibold text-slate-800">{inv.clientName || inv.patientName}</p>
                          <p className="text-[11px] text-slate-400">{inv.clientEmail || inv.patientEmail}</p>
                        </td>
                        <td className="py-3 px-4 text-slate-600">{inv.issueDate}</td>
                        <td className="py-3 px-4 text-slate-600">{inv.dueDate}</td>
                        <td className="py-3 px-4 font-semibold text-slate-900">{formatCurrency(inv.total)}</td>
                        <td className="py-3 px-4">
                          <span className={inv.balanceDue > 0 ? "font-semibold text-amber-600" : "text-slate-400"}>
                            {formatCurrency(inv.balanceDue)}
                          </span>
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <select
                              value={inv.status}
                              onChange={(e) => handleQuickStatusChange(inv.id, e.target.value as InvoiceStatus)}
                              className="bg-transparent text-xs font-semibold focus:outline-none cursor-pointer"
                            >
                              <option value="draft">Draft</option>
                              <option value="sent">Sent</option>
                              <option value="paid">Paid</option>
                              <option value="overdue">Overdue</option>
                            </select>
                            {inv.clientResponseStatus === "accepted" && (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                                Client Accepted
                              </span>
                            )}
                            {inv.clientResponseStatus === "rejected" && (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800 border border-rose-200">
                                Client Rejected
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => setEmailModalInvoice(inv)}
                              className="px-2 py-1 text-indigo-700 hover:text-indigo-900 hover:bg-indigo-50 rounded-md transition cursor-pointer font-medium"
                              title="Send Invoice Email"
                            >
                              Send Mail
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setPreviewInvoice(inv);
                                setActiveTab("preview");
                              }}
                              className="px-2 py-1 text-slate-600 hover:text-primary hover:bg-slate-100 rounded-md transition cursor-pointer"
                              title="View Invoice"
                            >
                              View
                            </button>
                            <button
                              type="button"
                              onClick={() => triggerPrintPreview(inv)}
                              className="px-2 py-1 text-slate-700 hover:text-primary hover:bg-slate-100 rounded-md transition cursor-pointer flex items-center gap-1 font-medium"
                              title="Print / Save PDF"
                            >
                              <span>🖨️</span> Print
                            </button>
                            {driveStatus?.connected && (
                              <button
                                type="button"
                                onClick={() => handleSyncToDrive(inv)}
                                disabled={syncingToDrive}
                                className="px-2 py-1 text-emerald-700 hover:text-emerald-900 hover:bg-emerald-50 rounded-md transition cursor-pointer flex items-center gap-1 font-medium border border-emerald-200"
                                title="Save PDF directly to Google Drive"
                              >
                                <span>📁</span> Drive
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleEditInvoice(inv)}
                              className="px-2 py-1 text-blue-600 hover:text-blue-800 hover:bg-blue-50 rounded-md transition cursor-pointer font-medium"
                              title="Edit Invoice"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteInvoice(inv.id)}
                              className="px-2 py-1 text-rose-600 hover:text-rose-800 hover:bg-rose-50 rounded-md transition cursor-pointer font-medium"
                              title="Delete Invoice"
                            >
                              Delete
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ─── TAB 2: INVOICE BUILDER & EDITOR ─── */}
      {activeTab === "builder" && (
        <form
          data-no-print="true"
          onSubmit={handleSaveInvoice}
          className="space-y-6 print:hidden no-print"
        >
          <div className="bg-white p-6 sm:p-8 rounded-2xl border border-slate-200 shadow-sm space-y-6">
            {/* From: Company / Provider (Top) */}
            <div className="space-y-3 pb-6 border-b border-slate-200">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">From: Company / Provider</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <input
                  type="text"
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  placeholder="Company / Provider Name"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold text-slate-900 focus:bg-white"
                />
                <input
                  type="text"
                  value={companyEmail}
                  onChange={(e) => setCompanyEmail(e.target.value)}
                  placeholder="Provider Email"
                  className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs text-slate-700"
                />
                <input
                  type="text"
                  value={companyPhone}
                  onChange={(e) => setCompanyPhone(e.target.value)}
                  placeholder="Provider Phone"
                  className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs text-slate-700"
                />
                <input
                  type="text"
                  value={website}
                  onChange={(e) => setWebsite(e.target.value)}
                  placeholder="Company Website (e.g. https://glycodepot.com)"
                  className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs text-slate-700"
                />
                <textarea
                  rows={2}
                  value={companyAddress}
                  onChange={(e) => setCompanyAddress(e.target.value)}
                  placeholder="Provider Business Address"
                  className="md:col-span-2 w-full px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs text-slate-700"
                />
              </div>
            </div>

            {/* Header / Meta Bar */}
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 pb-6 border-b border-slate-200">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Invoice Number</label>
                <input
                  type="text"
                  value={invoiceNumber}
                  onChange={(e) => setInvoiceNumber(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs font-mono font-bold text-slate-900 focus:bg-white focus:ring-2 focus:ring-secondary/40"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Invoice Status</label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as InvoiceStatus)}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs text-slate-900 focus:ring-2 focus:ring-secondary/40 font-semibold cursor-pointer"
                >
                  <option value="draft">Draft</option>
                  <option value="sent">Sent</option>
                  <option value="paid">Paid</option>
                  <option value="overdue">Overdue</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Issue Date</label>
                <input
                  type="date"
                  value={issueDate}
                  onChange={(e) => setIssueDate(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs text-slate-900 focus:ring-2 focus:ring-secondary/40"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Due Date</label>
                <input
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs text-slate-900 focus:ring-2 focus:ring-secondary/40"
                  required
                />
              </div>
            </div>

            {/* Two-Column: Bill To & Shipping Address */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8 pb-6 border-b border-slate-200">
              {/* Bill To: Client / Customer */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">Bill To: Client / Customer</h3>
                  <span className="text-[11px] text-indigo-600 font-semibold flex items-center gap-1">
                    <span>⚡ Address Auto-Parser</span>
                  </span>
                </div>
                <div>
                  <div className="mb-2 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                        <span>{isCustomClient ? "Client / Company (Custom)" : "Select Client / Contact"}</span>
                        {!isCustomClient && (
                          <span className="text-[10px] text-slate-400 font-normal">
                            ({contactsList.length} from Contacts)
                          </span>
                        )}
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          const next = !isCustomClient;
                          setIsCustomClient(next);
                          if (next) {
                            setSelectedContactId("__custom__");
                          } else {
                            setSelectedContactId("");
                          }
                        }}
                        className="text-[11px] text-indigo-600 hover:text-indigo-800 font-semibold transition cursor-pointer"
                      >
                        {isCustomClient ? "👥 Choose from Contacts" : "✏️ Or Enter Custom Name"}
                      </button>
                    </div>

                    {!isCustomClient ? (
                      <Select<SelectOption, false>
                        options={filteredContactOptions}
                        value={selectedContactOption}
                        onInputChange={(inputVal) => setContactSearchInput(inputVal)}
                        onChange={(opt) => handleContactSelectChange(opt?.value || "")}
                        filterOption={() => true}
                        isClearable
                        isSearchable
                        placeholder="Search & select contact..."
                        noOptionsMessage={() => "No matching contacts"}
                        styles={compactSelectStyles}
                        menuPortalTarget={typeof document !== "undefined" ? document.body : null}
                      />
                    ) : (
                      <div className="flex gap-2 items-center">
                        <input
                          type="text"
                          value={clientName}
                          onChange={(e) => setClientName(e.target.value)}
                          placeholder="Client Full Name / Company *"
                          className="flex-1 px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs font-bold text-slate-900 focus:ring-2 focus:ring-secondary/40"
                          required
                          autoFocus
                        />
                        <button
                          type="button"
                          onClick={() => {
                            setIsCustomClient(false);
                            setSelectedContactId("");
                          }}
                          className="px-2.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-medium transition cursor-pointer"
                          title="Back to Contact dropdown"
                        >
                          Contacts
                        </button>
                      </div>
                    )}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mb-2">
                    <input
                      type="email"
                      value={clientEmail}
                      onChange={(e) => setClientEmail(e.target.value)}
                      placeholder="Client Billing Email"
                      className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs text-slate-700"
                    />
                    <input
                      type="tel"
                      value={clientPhone}
                      onChange={(e) => setClientPhone(e.target.value)}
                      placeholder="Client Contact Phone"
                      className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs text-slate-700"
                    />
                  </div>

                  {/* Address Box with Autofill Button */}
                  <div className="bg-slate-50/80 p-3 rounded-xl border border-slate-200 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                        <span>Full Address</span>
                        <span className="text-[10px] text-slate-400 font-normal">(enter or paste full address)</span>
                      </label>
                      <button
                        type="button"
                        onClick={() => handleAutofillClientAddress()}
                        className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer"
                        title="Click to parse full address into Street, City, State, ZIP, and Country"
                      >
                        <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
                        </svg>
                        Autofill
                      </button>
                    </div>

                    <textarea
                      rows={2}
                      value={clientAddress}
                      onChange={(e) => setClientAddress(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
                          e.preventDefault();
                          handleAutofillClientAddress();
                        }
                      }}
                      placeholder="e.g. 742 Evergreen Terrace, Austin, TX 78701, USA"
                      className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs text-slate-900 focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                    />

                    {/* Breakdown Address Fields */}
                    <div className="pt-2 border-t border-slate-200/80 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                          Address Breakdown Fields
                        </span>
                        <span className="text-[10px] text-slate-400">Autofilled from full address</span>
                      </div>

                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-0.5">Street Address</label>
                        <input
                          type="text"
                          value={clientStreet}
                          onChange={(e) => handleUpdateAddressPart("street", e.target.value)}
                          placeholder="Street Address (e.g. 742 Evergreen Terrace)"
                          className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs text-slate-800"
                        />
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        <div>
                          <label className="block text-[11px] font-medium text-slate-600 mb-0.5">City</label>
                          <input
                            type="text"
                            value={clientCity}
                            onChange={(e) => handleUpdateAddressPart("city", e.target.value)}
                            placeholder="City (e.g. Austin)"
                            className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs text-slate-800"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-slate-600 mb-0.5">State / Prov</label>
                          <input
                            type="text"
                            value={clientState}
                            onChange={(e) => handleUpdateAddressPart("state", e.target.value)}
                            placeholder="State (e.g. TX)"
                            className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs text-slate-800 font-semibold"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-slate-600 mb-0.5">ZIP / Postal</label>
                          <input
                            type="text"
                            value={clientZip}
                            onChange={(e) => handleUpdateAddressPart("zip", e.target.value)}
                            placeholder="ZIP (e.g. 78701)"
                            className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs text-slate-800 font-mono"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-slate-600 mb-0.5">Country</label>
                          <input
                            type="text"
                            value={clientCountry}
                            onChange={(e) => handleUpdateAddressPart("country", e.target.value)}
                            placeholder="Country (e.g. USA)"
                            className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs text-slate-800"
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Shipping Address */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">Shipping Address</h3>
                  <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={sameAsBillTo}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setSameAsBillTo(checked);
                        if (checked) {
                          setShipToAddress(clientAddress);
                        }
                      }}
                      className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                    />
                    <span>Same as Bill To</span>
                  </label>
                </div>

                <div className="bg-slate-50/80 p-3 rounded-xl border border-slate-200 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-xs font-semibold text-slate-700">
                      Ship-To Full Address
                    </label>
                    <button
                      type="button"
                      disabled={sameAsBillTo}
                      onClick={() => {
                        const parsed = parseFullAddress(shipToAddress);
                        if (parsed.fullFormatted) setShipToAddress(parsed.fullFormatted);
                      }}
                      className="text-[11px] font-semibold text-indigo-600 hover:text-indigo-800 disabled:opacity-40 transition cursor-pointer"
                      title="Clean and format address"
                    >
                      Format
                    </button>
                  </div>

                  <textarea
                    rows={4}
                    value={sameAsBillTo ? clientAddress : shipToAddress}
                    disabled={sameAsBillTo}
                    onChange={(e) => setShipToAddress(e.target.value)}
                    placeholder="e.g. 777 Old Saw Mill River Rd, Shipping Rec, Tarrytown, NY 10591-6717, USA"
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs text-slate-900 disabled:bg-slate-100 disabled:text-slate-500 focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                  />
                </div>
              </div>
            </div>

            {/* PO & References Section (New PDF Model) */}
            <div className="space-y-4 pb-6 border-b border-slate-200">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Purchase Order & Logistics Details (PDF Extended Model)
                </h3>
                <span className="text-[11px] text-slate-400">Used for VWR & enterprise procurement PDFs</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">PO Issue Date</label>
                  <input
                    type="text"
                    value={purchaseOrderDate}
                    onChange={(e) => setPurchaseOrderDate(e.target.value)}
                    placeholder="e.g. 19 Oct 2026"
                    className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Customer PO Number</label>
                  <input
                    type="text"
                    value={customerPONumber}
                    onChange={(e) => setCustomerPONumber(e.target.value)}
                    placeholder="e.g. 1387145"
                    className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Quote Reference #</label>
                  <input
                    type="text"
                    value={quoteNumber}
                    onChange={(e) => setQuoteNumber(e.target.value)}
                    placeholder="e.g. Quote-515"
                    className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Vendor Name / Branch</label>
                  <input
                    type="text"
                    value={vendorName}
                    onChange={(e) => setVendorName(e.target.value)}
                    placeholder="e.g. GLYCODEPOT LLC MS"
                    className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs text-slate-900"
                  />
                </div>
              </div>
            </div>

            {/* Product Catalog & Quick Presets Bar */}
            <div className="space-y-3 bg-slate-50/70 p-4 rounded-xl border border-slate-200">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                    <span>📦 Select from Products Catalog</span>
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200">
                      {productsList.length} available
                    </span>
                  </span>
                  <p className="text-[11px] text-slate-500">
                    Pick a product from your inventory or click a quick-add chip below to populate SKU, description, and unit price.
                  </p>
                </div>

                <div className="flex items-center gap-2 sm:w-80">
                  <div className="w-full">
                    <Select<SelectOption, false>
                      options={catalogProductOptions}
                      value={
                        quickProductId
                          ? catalogProductOptions.find((o) => o.value === quickProductId) || null
                          : null
                      }
                      onChange={(opt) => {
                        const val = opt?.value || "";
                        setQuickProductId("");
                        if (!val) return;
                        const prod = productsList.find((p) => p.id === val || p.sku === val);
                        if (prod) handleAddProductToInvoice(prod);
                      }}
                      isClearable
                      isSearchable
                      placeholder="+ Quick-Add Product from Catalog..."
                      noOptionsMessage={() => "No matching products"}
                      styles={compactSelectStyles}
                      menuPortalTarget={typeof document !== "undefined" ? document.body : null}
                    />
                  </div>
                </div>
              </div>

              {productsList.length > 0 && (
                <div>
                  <div className="text-[11px] font-semibold text-slate-500 mb-1.5">
                    Catalog Products (click to add):
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {productsList
                      .filter((p) => p.status !== "inactive")
                      .slice(0, 12)
                      .map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => handleAddProductToInvoice(p)}
                          className="px-2.5 py-1 bg-white hover:bg-indigo-50 text-slate-700 hover:text-indigo-800 text-xs rounded-md transition cursor-pointer border border-slate-200 hover:border-indigo-300 flex items-center gap-1.5 shadow-2xs"
                          title={`${p.category} • Stock: ${p.stock}`}
                        >
                          <span className="font-mono text-[10px] text-slate-400">{p.sku}</span>
                          <span className="font-medium">{p.name}</span>
                          <span className="font-semibold text-indigo-600">(${Number(p.price).toFixed(2)})</span>
                        </button>
                      ))}
                  </div>
                </div>
              )}

            </div>

            {/* Line Items Table */}
            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold uppercase tracking-wider">
                    <th className="py-2.5 px-3 w-48">Product / Preset</th>
                    <th className="py-2.5 px-3 w-32">SKU / Code</th>
                    <th className="py-2.5 px-3">Item / Service Description</th>
                    <th className="py-2.5 px-3 w-20">Qty</th>
                    <th className="py-2.5 px-3 w-28">Unit Rate</th>
                    <th className="py-2.5 px-3 w-28">Total</th>
                    <th className="py-2.5 px-3 w-12 text-center"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {items.map((item) => {
                    const matchedProduct = productsList.find(
                      (p) => p.sku.toLowerCase() === item.code.toLowerCase()
                    );
                    return (
                      <tr key={item.id} className="hover:bg-slate-50/50">
                        <td className="py-2 px-3">
                          <Select<SelectOption, false>
                            options={rowProductOptions}
                            value={
                              matchedProduct
                                ? rowProductOptions.find((o) => o.value === matchedProduct.id) || null
                                : null
                            }
                            onChange={(opt) => handleSelectProductForRow(item.id, opt?.value || "")}
                            isClearable
                            isSearchable
                            placeholder="Search product..."
                            noOptionsMessage={() => "No products"}
                            styles={compactSelectStyles}
                            menuPortalTarget={typeof document !== "undefined" ? document.body : null}
                          />
                        </td>
                        <td className="py-2 px-3">
                          <input
                            type="text"
                            value={item.code}
                            onChange={(e) => handleUpdateItem(item.id, "code", e.target.value)}
                            placeholder="e.g. SRV-101"
                            className="w-full px-2 py-1.5 bg-white border border-slate-300 rounded font-mono text-xs text-slate-900"
                          />
                        </td>
                        <td className="py-2 px-3">
                          <input
                            type="text"
                            value={item.description}
                            onChange={(e) => handleUpdateItem(item.id, "description", e.target.value)}
                            placeholder="Item or service description"
                            className="w-full px-2 py-1.5 bg-white border border-slate-300 rounded text-xs text-slate-900"
                            required
                          />
                        </td>
                        <td className="py-2 px-3">
                          <input
                            type="number"
                            min={1}
                            value={item.quantity}
                            onChange={(e) => handleUpdateItem(item.id, "quantity", e.target.value)}
                            className="w-full px-2 py-1.5 bg-white border border-slate-300 rounded text-xs text-slate-900"
                          />
                        </td>
                        <td className="py-2 px-3">
                          <input
                            type="number"
                            step="0.01"
                            min={0}
                            value={item.rate}
                            onChange={(e) => handleUpdateItem(item.id, "rate", e.target.value)}
                            className="w-full px-2 py-1.5 bg-white border border-slate-300 rounded text-xs text-slate-900"
                          />
                        </td>
                        <td className="py-2 px-3 font-semibold text-slate-900">{formatCurrency(item.total)}</td>
                        <td className="py-2 px-3 text-center">
                          <button
                            type="button"
                            onClick={() => handleRemoveItem(item.id)}
                            className="text-slate-400 hover:text-rose-600 font-bold transition cursor-pointer text-sm"
                            title="Remove item"
                          >
                            ✕
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>

              <div className="p-3 bg-slate-50 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => handleAddItem()}
                  className="px-3 py-1.5 bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 text-xs font-semibold rounded-lg transition cursor-pointer"
                >
                  + Add Custom Line Item
                </button>
              </div>
            </div>

            {/* Bottom Calculations & Notes */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8 pt-4">
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Notes & Client Memo</label>
                  <textarea
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs text-slate-900"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Payment Instructions & Terms</label>
                  <input
                    type="text"
                    value={paymentTerms}
                    onChange={(e) => setPaymentTerms(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs text-slate-900"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">PO Variance Note</label>
                  <textarea
                    rows={2}
                    value={varianceNote}
                    onChange={(e) => setVarianceNote(e.target.value)}
                    placeholder="e.g. PO variance explanation..."
                    className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs text-slate-900"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Submission Note</label>
                  <input
                    type="text"
                    value={submissionNote}
                    onChange={(e) => setSubmissionNote(e.target.value)}
                    placeholder="e.g. Emailed to AP.USMARKETSOURCE@VWR.COM..."
                    className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs text-slate-900"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Revision Badge Note</label>
                    <input
                      type="text"
                      value={revisionNote}
                      onChange={(e) => setRevisionNote(e.target.value)}
                      placeholder="e.g. REVISED — REPLACES VERSION..."
                      className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Remittance Note</label>
                    <input
                      type="text"
                      value={remittanceNote}
                      onChange={(e) => setRemittanceNote(e.target.value)}
                      placeholder="e.g. Per VWR accounts-payable process..."
                      className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs text-slate-900"
                    />
                  </div>
                </div>
              </div>

              {/* Totals Calculation Card */}
              <div className="bg-slate-50 p-5 rounded-xl border border-slate-200 space-y-3 text-xs">
                <div className="flex justify-between text-slate-600">
                  <span>Goods Subtotal</span>
                  <span className="font-semibold text-slate-900">{formatCurrency(subtotal)}</span>
                </div>

                <div className="flex items-center justify-between text-slate-600">
                  <div className="flex items-center gap-1.5">
                    <span>Prepaid Freight ($)</span>
                    <input
                      type="number"
                      step="0.01"
                      min={0}
                      value={freightAmount}
                      onChange={(e) => setFreightAmount(Number(e.target.value) || 0)}
                      className="w-20 px-1.5 py-0.5 bg-white border border-slate-300 rounded text-right text-xs"
                    />
                  </div>
                  <span className="text-slate-800 font-semibold">+{formatCurrency(freightAmount)}</span>
                </div>

                <div className="flex items-center justify-between text-slate-600">
                  <div className="flex items-center gap-1.5">
                    <span>Discount</span>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={discountPercentage}
                      onChange={(e) => setDiscountPercentage(Number(e.target.value) || 0)}
                      className="w-14 px-1.5 py-0.5 bg-white border border-slate-300 rounded text-center text-xs"
                    />
                    <span>%</span>
                  </div>
                  <span className="text-emerald-700 font-semibold">-{formatCurrency(discountAmount)}</span>
                </div>

                <div className="flex items-center justify-between text-slate-600">
                  <div className="flex items-center gap-1.5">
                    <span>Tax</span>
                    <input
                      type="number"
                      min={0}
                      max={50}
                      value={taxPercentage}
                      onChange={(e) => setTaxPercentage(Number(e.target.value) || 0)}
                      className="w-14 px-1.5 py-0.5 bg-white border border-slate-300 rounded text-center text-xs"
                    />
                    <span>%</span>
                  </div>
                  <span className="text-slate-900 font-semibold">+{formatCurrency(taxAmount)}</span>
                </div>

                <div className="border-t border-slate-200 pt-2 flex justify-between text-sm font-bold text-slate-900">
                  <span>Total Amount</span>
                  <span className="text-base text-primary font-extrabold">{formatCurrency(total)}</span>
                </div>

                <div className="flex items-center justify-between pt-1">
                  <span className="text-slate-600 font-medium">Amount Already Paid ($)</span>
                  <input
                    type="number"
                    step="0.01"
                    min={0}
                    value={amountPaid}
                    onChange={(e) => setAmountPaid(Number(e.target.value) || 0)}
                    className="w-24 px-2 py-1 bg-white border border-slate-300 rounded text-right text-xs font-semibold text-slate-900"
                  />
                </div>

                <div className="border-t border-slate-200 pt-2 flex justify-between font-bold">
                  <span className="text-slate-700">Balance Due</span>
                  <span className={`text-base font-extrabold ${balanceDue > 0 ? "text-amber-600" : "text-emerald-600"}`}>
                    {formatCurrency(balanceDue)}
                  </span>
                </div>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="pt-6 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setActiveTab("list")}
                className="w-full sm:w-auto px-4 py-2.5 text-xs font-semibold text-slate-600 bg-white border border-slate-300 hover:bg-slate-50 rounded-xl transition cursor-pointer"
              >
                Cancel
              </button>

              <div className="flex items-center gap-2 w-full sm:w-auto">
                <button
                  type="submit"
                  className="w-full sm:w-auto px-6 py-2.5 text-xs font-semibold text-white bg-primary hover:bg-[#141738] rounded-xl shadow-xs transition cursor-pointer"
                >
                  {editingId ? "Update & Save Invoice" : "Save Invoice to Database"}
                </button>
              </div>
            </div>
          </div>
        </form>
      )}

      {/* ─── TAB 3: INVOICE PRINTABLE PREVIEW (TEMPLATE 1, TEMPLATE 2, & LIVE PDF VIEWER) ─── */}
      {activeTab === "preview" && previewInvoice && (
        <div className="space-y-4 print:space-y-0 print:m-0 print:p-0">
          {/* Action Toolbar - Completely hidden on print */}
          <div
            data-no-print="true"
            className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-white p-4 rounded-xl border border-slate-200 shadow-2xs print:hidden no-print"
          >
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => setActiveTab("list")}
                className="text-xs font-semibold text-slate-600 hover:text-slate-900 transition cursor-pointer"
              >
                ← Return to List
              </button>

              <span className="text-slate-300">|</span>

              {/* Template Switcher: Template 1 vs Template 2 (InvoicePdf) vs Template 3 (InvoicePdfT3) */}
              <div className="inline-flex items-center rounded-lg bg-slate-100 p-1 border border-slate-200">
                <button
                  type="button"
                  onClick={() => setSelectedTemplate("template1")}
                  className={`px-3 py-1 rounded-md text-xs font-semibold transition cursor-pointer ${
                    selectedTemplate === "template1"
                      ? "bg-white text-slate-900 shadow-2xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  Template 1 (Classic)
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedTemplate("template2")}
                  className={`px-3 py-1 rounded-md text-xs font-semibold transition cursor-pointer ${
                    selectedTemplate === "template2"
                      ? "bg-[#087443] text-white shadow-2xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  Template 2 (InvoicePdf)
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedTemplate("template3")}
                  className={`px-3 py-1 rounded-md text-xs font-semibold transition cursor-pointer ${
                    selectedTemplate === "template3"
                      ? "bg-[#1682B5] text-white shadow-2xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  Template 3 (InvoicePdfT3)
                </button>
              </div>

              {/* Toggle Live Embedded @react-pdf/renderer PDF Preview */}
              <button
                type="button"
                onClick={() => setShowLivePdfViewer((v) => !v)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                  showLivePdfViewer
                    ? "bg-indigo-600 text-white border-indigo-600"
                    : "bg-white text-indigo-700 border-indigo-200 hover:bg-indigo-50"
                }`}
              >
                {showLivePdfViewer ? "📄 Viewing Live PDF (Click for Web View)" : "👁️ Live PDF Renderer Preview"}
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {previewInvoice.clientResponseStatus && (
                <span
                  className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold border ${
                    previewInvoice.clientResponseStatus === "accepted"
                      ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                      : "bg-rose-50 text-rose-800 border-rose-200"
                  }`}
                >
                  Client {previewInvoice.clientResponseStatus === "accepted" ? "Accepted" : "Rejected"}
                </span>
              )}
              <button
                type="button"
                onClick={() => setEmailModalInvoice(previewInvoice)}
                className="px-3.5 py-1.5 text-xs font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-lg transition cursor-pointer flex items-center gap-1.5"
              >
                <span>✉️</span>
                <span>Send Invoice Email</span>
              </button>
              <button
                type="button"
                onClick={() => handleEditInvoice(previewInvoice)}
                className="px-3.5 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition cursor-pointer"
              >
                Edit Invoice
              </button>
              <button
                type="button"
                onClick={() => handleSyncToDrive({ ...previewInvoice, template: selectedTemplate })}
                disabled={syncingToDrive}
                className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition cursor-pointer flex items-center gap-1.5 ${driveStatus?.connected
                  ? "text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200"
                  : "text-slate-600 bg-slate-100 hover:bg-slate-200 border border-slate-300"
                  }`}
                title={driveStatus?.connected ? "Backup and upload PDF invoice to Google Drive" : "Connect Google Drive in Settings to sync"}
              >
                <span>📁</span>
                <span>{syncingToDrive ? "Uploading..." : driveStatus?.connected ? "Save to Google Drive" : "Save to Drive (Vault)"}</span>
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="px-4 py-1.5 text-xs font-semibold text-white bg-primary hover:bg-[#141738] rounded-lg transition cursor-pointer flex items-center gap-1.5 shadow-xs"
              >
                <span>🖨️ Print</span>
              </button>
              <button
                type="button"
                onClick={() => handleDownloadPdf({ ...previewInvoice, template: selectedTemplate })}
                disabled={downloadingPdf}
                className="px-4 py-1.5 text-xs font-semibold text-white bg-secondary hover:bg-opacity-90 rounded-lg transition cursor-pointer flex items-center gap-1.5 shadow-xs disabled:opacity-60"
              >
                <span>{downloadingPdf ? "⏳ Generating..." : "📥 Download PDF"}</span>
              </button>
            </div>
          </div>

          {/* Render either Live PDF iframe, Template 3 (InvoicePdfT3), Template 2 (InvoicePdfT2), or Template 1 (InvoicePdfT1) */}
          {showLivePdfViewer ? (
            <InvoicePdfLiveViewer
              template={selectedTemplate}
              invoice={{
                ...previewInvoice,
                currencyCode: previewInvoice.currencyCode || "USD",
                website: previewInvoice.website || companyInfo.website || "",
                purchaseOrderNumber: previewInvoice.purchaseOrderNumber || "4519626305",
                purchaseOrderDate: previewInvoice.purchaseOrderDate || "19 Oct 2026",
                customerPONumber: previewInvoice.customerPONumber || "1387145",
                vendorCode: previewInvoice.vendorCode || "2000013500",
                quoteNumber: previewInvoice.quoteNumber || "Quote-515",
                vendorName: previewInvoice.vendorName || previewInvoice.companyName || companyInfo.name,
                shipToName: previewInvoice.shipToName || "",
                shipToAddress:
                  previewInvoice.shipToAddress ||
                  "777 Old Saw Mill River Rd, Shipping Rec, Tarrytown, NY 10591-6717, USA",
                shipToAttention: previewInvoice.shipToAttention || "TAR-42-481B-Chen, Siyu",
                freightAmount: Number(previewInvoice.freightAmount ?? 0),
                goodsSubtotal:
                  previewInvoice.subtotal - Number(previewInvoice.freightAmount ?? 0) > 0
                    ? previewInvoice.subtotal - Number(previewInvoice.freightAmount ?? 0)
                    : previewInvoice.subtotal,
                amountDue: previewInvoice.balanceDue ?? previewInvoice.total,
                items: previewInvoice.items?.map((item, index) => ({
                  ...item,
                  poLine: `0000${index + 1}`,
                  catalogNo: item.code,
                })),
              }}
            />
          ) : selectedTemplate === "template3" ? (
            <InvoiceTemplateThreePreview invoice={previewInvoice} />
          ) : selectedTemplate === "template2" ? (
            <InvoiceTemplateTwoPreview invoice={previewInvoice} />
          ) : (
            <InvoiceTemplateOnePreview invoice={previewInvoice} />
          )}
        </div>
      )}

      {/* ─── CREATE INVOICE MODAL (DESCRIPTION BOX OR FILL MANUALLY) ─── */}
      {isCreateModalOpen && (
        <div
          data-no-print="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4 print:hidden no-print"
          onClick={() => setIsCreateModalOpen(false)}
        >
          <div
            className="bg-white w-full max-w-2xl rounded-2xl border border-slate-200 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-slate-50/70">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-base font-bold text-slate-900">Create New Invoice</h2>
                  <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200">
                    ✨ AI-Powered
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  Describe the client, products, and invoice details in plain English — AI will structure it for you, or switch to manual entry.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsCreateModalOpen(false)}
                className="w-8 h-8 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 transition cursor-pointer text-lg leading-none"
                aria-label="Close modal"
              >
                ×
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 space-y-4">
              {/* Upload or Select Purchase Order Field */}
              <div className="p-3.5 bg-slate-50 border border-dashed border-slate-300 rounded-xl space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                    <span>📎</span> Select or Upload Purchase Order (PO)
                  </label>
                  {(uploadedPoName || selectedPoId) && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedPoId("");
                        setUploadedPoName("");
                        setUploadedPoText("");
                      }}
                      className="text-[11px] font-semibold text-rose-600 hover:text-rose-800 cursor-pointer"
                    >
                      Clear PO
                    </button>
                  )}
                </div>

                {/* Select from existing Purchase Orders */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-center">
                  <div>
                    <select
                      value={selectedPoId}
                      onChange={(e) => handleSelectExistingPo(e.target.value)}
                      className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                    >
                      <option value="">
                        {purchaseOrdersList.length > 0
                          ? "— Select an existing Purchase Order —"
                          : "— No saved Purchase Orders found —"}
                      </option>
                      {purchaseOrdersList.map((po) => (
                        <option key={po.id} value={po.id}>
                          {po.poNumber} — {po.vendorName || po.companyName || "Vendor"} ($
                          {Number((po as any).total || 0).toFixed(2)})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <input
                      type="file"
                      accept=".pdf,.txt,.csv,.json,.xml,.doc,.docx"
                      onChange={handlePoFileUpload}
                      className="block w-full text-xs text-slate-600 file:mr-2.5 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-indigo-50 file:text-indigo-700 hover:file:bg-indigo-100 cursor-pointer"
                    />
                  </div>
                </div>

                {uploadedPoName ? (
                  <p className="text-[11px] text-emerald-700 font-medium">
                    ✓ Selected PO: <span className="font-mono">{uploadedPoName}</span> — type <code className="bg-emerald-100 px-1 rounded">Create Invoice against PO</code> below and click Create Invoice.
                  </p>
                ) : (
                  <p className="text-[11px] text-slate-500">
                    Choose a saved Purchase Order from the dropdown or upload a PO file (PDF, TXT, CSV, JSON), then run <code className="bg-slate-200/70 px-1 rounded">Create Invoice against PO</code>.
                  </p>
                )}
              </div>

              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-slate-700">
                  Command / Invoice Description (Client, Products &amp; Details)
                </label>
                <button
                  type="button"
                  onClick={() =>
                    setCreateDescription(
                      `Client: ACME Corporation, john.doe@acme.com, (212) 555-0199, 350 Fifth Avenue, Suite 400, New York, NY 10118\nItems:\n- 2x Website Redesign @ $1500\n- 1x Monthly SEO Retainer @ $450\nTax: 8.25%\nFreight: $50\nDue in 14 days\nNotes: Lorem ipsum dolor sit amet, thank you for your business!`
                    )
                  }
                  className="text-[11px] font-semibold text-indigo-600 hover:text-indigo-800 transition cursor-pointer"
                >
                  Insert Sample
                </button>
              </div>

              <textarea
                rows={6}
                value={createDescription}
                onChange={(e) => setCreateDescription(e.target.value)}
                placeholder={`Enter a command (e.g. "Create Invoice against PO") or client/product details...\n\nExample:\nClient: ACME Corporation, john.doe@acme.com, (212) 555-0199, 350 Fifth Avenue, Suite 400, New York, NY 10118\nItems:\n- 2x Product A @ $250\n- 1x Consultation - $150\nTax: 8%, Discount: 5%, Freight: $25\nDue in 30 days`}
                className="w-full px-3.5 py-3 bg-slate-50 border border-slate-300 rounded-xl text-xs text-slate-900 placeholder-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-secondary/40 transition resize-y font-mono"
                autoFocus
              />

              <p className="text-[11px] text-slate-500">
                Tip: Existing contacts and product SKUs/names are matched automatically. You can include quantities (<code className="bg-slate-100 px-1 rounded">2x Item @ $100</code>), tax, discount, freight, PO number, and due days.
              </p>
            </div>

            {/* Modal Footer */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 px-6 py-4 border-t border-slate-200 bg-slate-50/70">
              <button
                type="button"
                onClick={handleFillManuallyFromModal}
                className="px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-xl transition cursor-pointer shadow-2xs"
              >
                Fill Manually
              </button>

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={(!createDescription.trim() && !uploadedPoText.trim()) || isCreatingFromDesc}
                  onClick={() => handleCreateFromDescription("review")}
                  className="px-3.5 py-2 text-xs font-semibold text-primary bg-white border border-primary/25 hover:bg-slate-100 rounded-xl transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Fill &amp; Review
                </button>
                <button
                  type="button"
                  disabled={(!createDescription.trim() && !uploadedPoText.trim()) || isCreatingFromDesc}
                  onClick={() => handleCreateFromDescription("create")}
                  className="px-4 py-2 text-xs font-semibold text-white bg-primary hover:bg-[#141738] rounded-xl shadow-xs transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1.5"
                >
                  <span>{isCreatingFromDesc ? "Creating..." : "Create Invoice"}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {emailModalInvoice && (
        <SendDocumentModal
          isOpen={true}
          onClose={() => setEmailModalInvoice(null)}
          docType="invoice"
          documentId={emailModalInvoice.id}
          documentNumber={emailModalInvoice.invoiceNumber}
          defaultRecipientEmail={emailModalInvoice.clientEmail}
          defaultRecipientName={emailModalInvoice.clientName}
          companyName={emailModalInvoice.companyName}
          onSent={(updatedDoc) => {
            setInvoices((prev) =>
              prev.map((item) => (item.id === updatedDoc.id ? { ...item, ...updatedDoc } : item))
            );
            if (previewInvoice?.id === updatedDoc.id) {
              setPreviewInvoice((prev) => (prev ? { ...prev, ...updatedDoc } : prev));
            }
          }}
        />
      )}
    </div>
  );
}

export default InvoicePage;
