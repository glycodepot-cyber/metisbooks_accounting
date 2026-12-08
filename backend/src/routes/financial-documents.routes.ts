import { Router } from "express";
import { requireAuth } from "../middleware/auth.middleware.js";
import {
  createInvoice,
  createPurchaseOrder,
  createQuotation,
  deleteInvoice,
  deletePurchaseOrder,
  deleteQuotation,
  listInvoices,
  listPurchaseOrders,
  listQuotations,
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

export const quotationsRouter = Router();
quotationsRouter.get("/", requireAuth, listQuotations);
quotationsRouter.post("/", requireAuth, createQuotation);
quotationsRouter.put("/:id", requireAuth, updateQuotation);
quotationsRouter.patch("/:id", requireAuth, updateQuotation);
quotationsRouter.delete("/:id", requireAuth, deleteQuotation);

export const purchaseOrdersRouter = Router();
purchaseOrdersRouter.get("/", requireAuth, listPurchaseOrders);
purchaseOrdersRouter.post("/", requireAuth, createPurchaseOrder);
purchaseOrdersRouter.put("/:id", requireAuth, updatePurchaseOrder);
purchaseOrdersRouter.patch("/:id", requireAuth, updatePurchaseOrder);
purchaseOrdersRouter.delete("/:id", requireAuth, deletePurchaseOrder);
