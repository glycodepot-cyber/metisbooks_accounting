import { Router } from "express";
import { requireAuth } from "../middleware/auth.middleware.js";
import {
  createInvoice,
  createPublicLinkHandler,
  createPurchaseOrder,
  createQuotation,
  createSendEmailHandler,
  deleteInvoice,
  deletePurchaseOrder,
  deleteQuotation,
  getPublicDocument,
  getPublicDocumentPdf,
  listInvoices,
  listPurchaseOrders,
  listQuotations,
  respondToPublicDocument,
  updateInvoice,
  updatePurchaseOrder,
  updateQuotation,
} from "../controllers/financial-documents.controller.js";

export const invoicesRouter = Router();
invoicesRouter.get("/", requireAuth, listInvoices);
invoicesRouter.post("/", requireAuth, createInvoice);
invoicesRouter.put("/:id", requireAuth, updateInvoice);
invoicesRouter.patch("/:id", requireAuth, updateInvoice);
invoicesRouter.delete("/:id", requireAuth, deleteInvoice);
invoicesRouter.post("/:id/public-link", requireAuth, createPublicLinkHandler("invoice"));
invoicesRouter.post("/:id/send-email", requireAuth, createSendEmailHandler("invoice"));

export const quotationsRouter = Router();
quotationsRouter.get("/", requireAuth, listQuotations);
quotationsRouter.post("/", requireAuth, createQuotation);
quotationsRouter.put("/:id", requireAuth, updateQuotation);
quotationsRouter.patch("/:id", requireAuth, updateQuotation);
quotationsRouter.delete("/:id", requireAuth, deleteQuotation);
quotationsRouter.post("/:id/public-link", requireAuth, createPublicLinkHandler("quotation"));
quotationsRouter.post("/:id/send-email", requireAuth, createSendEmailHandler("quotation"));

export const purchaseOrdersRouter = Router();
purchaseOrdersRouter.get("/", requireAuth, listPurchaseOrders);
purchaseOrdersRouter.post("/", requireAuth, createPurchaseOrder);
purchaseOrdersRouter.put("/:id", requireAuth, updatePurchaseOrder);
purchaseOrdersRouter.patch("/:id", requireAuth, updatePurchaseOrder);
purchaseOrdersRouter.delete("/:id", requireAuth, deletePurchaseOrder);
purchaseOrdersRouter.post("/:id/public-link", requireAuth, createPublicLinkHandler("purchase-order"));
purchaseOrdersRouter.post("/:id/send-email", requireAuth, createSendEmailHandler("purchase-order"));

export const publicDocumentsRouter = Router();
publicDocumentsRouter.get("/:docType/:token/pdf", getPublicDocumentPdf);
publicDocumentsRouter.get("/:docType/:token", getPublicDocument);
publicDocumentsRouter.post("/:docType/:token/respond", respondToPublicDocument);
