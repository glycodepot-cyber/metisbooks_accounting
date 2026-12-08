import { Router } from "express";
import { requireAuth } from "../middleware/auth.middleware.js";
import {
  createCrmDeal,
  deleteCrmDeal,
  getContactDeals,
  getCrmStageMappings,
  linkContactToCrmDeal,
  listCrmDeals,
  syncCrmDealsFromVotel,
  updateCrmDeal,
  updateCrmStageMappings,
} from "../controllers/crm.controller.js";
import {
  getDealFinancialRollups,
  getFinancialSyncStatus,
  listFinancialSyncLogs,
  listFinancialSyncRecords,
  syncBatchFinancialDocuments,
  syncSingleFinancialDocument,
} from "../controllers/financial-sync.controller.js";

export const crmRouter = Router();

crmRouter.get("/deals", requireAuth, listCrmDeals);
crmRouter.post("/deals", requireAuth, createCrmDeal);
crmRouter.post("/deals/sync", requireAuth, syncCrmDealsFromVotel);
crmRouter.put("/deals/:id", requireAuth, updateCrmDeal);
crmRouter.patch("/deals/:id", requireAuth, updateCrmDeal);
crmRouter.patch("/deals/:id/contact", requireAuth, linkContactToCrmDeal);
crmRouter.delete("/deals/:id", requireAuth, deleteCrmDeal);

crmRouter.get("/contacts/:contactId/deals", requireAuth, getContactDeals);

crmRouter.get("/stage-mappings", requireAuth, getCrmStageMappings);
crmRouter.put("/stage-mappings", requireAuth, updateCrmStageMappings);

// ─── Phase 5: Financial Document Sync (MetisSuite -> Votel) ───────────────────
crmRouter.get("/financial-sync/status", requireAuth, getFinancialSyncStatus);
crmRouter.get("/financial-sync/records", requireAuth, listFinancialSyncRecords);
crmRouter.get("/financial-sync/rollups", requireAuth, getDealFinancialRollups);
crmRouter.get("/deals/:dealId/financial-documents", requireAuth, getDealFinancialRollups);
crmRouter.get("/financial-sync/logs", requireAuth, listFinancialSyncLogs);
crmRouter.post("/financial-sync/document", requireAuth, syncSingleFinancialDocument);
crmRouter.post("/financial-sync/batch", requireAuth, syncBatchFinancialDocuments);
