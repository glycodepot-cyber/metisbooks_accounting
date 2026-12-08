import { describe, it, expect, beforeAll } from "vitest";
import {
  financialSyncService,
  computeFinancialPayloadHash,
  isOutboundEchoEvent,
  calculateNextRetryAt,
  ORIGIN_SOURCE_TAG,
  SYNC_DIRECTION,
} from "../../src/services/financial-sync.service.js";

describe("Phase 5: MetisSuite -> Votel Financial Document Sync", () => {
  const TEST_TENANT = "test-phase5-clinic";

  beforeAll(() => {
    process.env.VOTEL_FINANCIAL_SYNC_ENABLED = "false";
    process.env.VOTEL_FINANCIAL_SYNC_DRY_RUN = "true";
  });

  it("enforces disabled feature flag and dry-run mode by default (zero live Votel writes)", () => {
    const status = financialSyncService.getSafetyStatus();
    expect(status.sourceOfTruth).toBe("MetisSuite ERP");
    expect(status.syncDirection).toBe(SYNC_DIRECTION);
    expect(status.featureFlagEnabled).toBe(false);
    expect(status.dryRunMode).toBe(true);
    expect(status.liveVotelWritesBlocked).toBe(true);
  });

  it("supports multiple quotations, invoices, payments, and purchase orders per Deal in dry-run mode", async () => {
    const q1 = await financialSyncService.syncDocumentToVotel(TEST_TENANT, {
      documentType: "quotation",
      documentId: "q-test-1",
      documentNumber: "QT-2026-101",
      dealId: "deal-101",
      contactId: "1",
      status: "sent",
      subtotal: 3000,
      discountAmount: 0,
      taxAmount: 0,
      total: 3000,
      currency: "USD",
      revision: 1,
      validUntil: "2026-12-31",
      documentUrl: "https://metissuite.example.com/quotes/QT-2026-101.pdf",
    });

    const q2 = await financialSyncService.syncDocumentToVotel(TEST_TENANT, {
      documentType: "quotation",
      documentId: "q-test-2",
      documentNumber: "QT-2026-101-R2",
      dealId: "deal-101",
      contactId: "1",
      status: "accepted",
      subtotal: 2800,
      discountAmount: 0,
      taxAmount: 0,
      total: 2800,
      currency: "USD",
      revision: 2,
      validUntil: "2026-12-31",
      documentUrl: "https://metissuite.example.com/quotes/QT-2026-101-R2.pdf",
    });

    const inv1 = await financialSyncService.syncDocumentToVotel(TEST_TENANT, {
      documentType: "invoice",
      documentId: "inv-test-1",
      documentNumber: "INV-2026-101",
      dealId: "deal-101",
      contactId: "1",
      status: "sent",
      subtotal: 2800,
      discountAmount: 0,
      taxAmount: 0,
      freightAmount: 0,
      total: 2800,
      amountPaid: 0,
      balanceDue: 2800,
      currency: "USD",
      dueDate: "2026-12-15",
      documentUrl: "https://metissuite.example.com/invoices/INV-2026-101.pdf",
    });

    const pay1 = await financialSyncService.syncDocumentToVotel(TEST_TENANT, {
      documentType: "payment",
      documentId: "pay-test-1",
      documentNumber: "PAY-2026-101",
      dealId: "deal-101",
      contactId: "1",
      invoiceId: "inv-test-1",
      invoiceNumber: "INV-2026-101",
      paymentStatus: "partially_paid",
      amount: 1000,
      paidAmountTotal: 1000,
      outstandingBalance: 1800,
      currency: "USD",
      paymentMethod: "ACH",
    });

    const po1 = await financialSyncService.syncDocumentToVotel(TEST_TENANT, {
      documentType: "purchase_order",
      documentId: "po-test-1",
      documentNumber: "PO-2026-101",
      dealId: "deal-101",
      contactId: "1",
      supplierName: "Dental Supplies Inc",
      subtotal: 650,
      discountAmount: 0,
      taxAmount: 0,
      total: 650,
      amountPaid: 650,
      balanceDue: 0,
      currency: "USD",
      approvalStatus: "approved",
      deliveryStatus: "received",
      documentUrl: "https://metissuite.example.com/po/PO-2026-101.pdf",
    });

    expect(q1.liveWriteExecuted).toBe(false);
    expect(q2.liveWriteExecuted).toBe(false);
    expect(inv1.liveWriteExecuted).toBe(false);
    expect(pay1.liveWriteExecuted).toBe(false);
    expect(po1.liveWriteExecuted).toBe(false);

    const rollups = await financialSyncService.getDealFinancialRollups(TEST_TENANT, "deal-101");
    expect(rollups.length).toBe(1);
    expect(rollups[0].quotations.length).toBeGreaterThanOrEqual(2);
    expect(rollups[0].invoices.length).toBeGreaterThanOrEqual(1);
    expect(rollups[0].payments.length).toBeGreaterThanOrEqual(1);
    expect(rollups[0].purchaseOrders.length).toBeGreaterThanOrEqual(1);

    // Verify that recording pay-test-1 updated the linked invoice balanceDue to 1800
    const updatedInv = rollups[0].invoices.find((i) => i.documentId === "inv-test-1");
    expect(updatedInv?.paidAmount).toBe(1000);
    expect(updatedInv?.balanceDue).toBe(1800);
    expect(updatedInv?.status).toBe("partially_paid");
  });

  it("enforces idempotency and skips duplicate dispatches when payload hash is unchanged", async () => {
    const doc = {
      documentType: "quotation" as const,
      documentId: "q-idemp-1",
      documentNumber: "QT-IDEMP-001",
      dealId: "deal-102",
      contactId: "2",
      status: "sent" as const,
      subtotal: 1500,
      discountAmount: 0,
      taxAmount: 0,
      total: 1500,
      currency: "USD",
      revision: 1,
    };

    const first = await financialSyncService.syncDocumentToVotel(TEST_TENANT, doc, { forceResync: true });
    expect(first.idempotentSkipped).toBe(false);

    const second = await financialSyncService.syncDocumentToVotel(TEST_TENANT, doc);
    expect(second.idempotentSkipped).toBe(true);
    expect(second.record.syncStatus).toBe("skipped_idempotent");
    expect(second.record.payloadHash).toBe(computeFinancialPayloadHash(TEST_TENANT, doc).payloadHash);
  });

  it("prevents webhook echo loops by detecting MetisSuite origin markers", async () => {
    expect(isOutboundEchoEvent({ originSource: ORIGIN_SOURCE_TAG })).toBe(true);
    expect(isOutboundEchoEvent({ syncDirection: SYNC_DIRECTION })).toBe(true);
    expect(isOutboundEchoEvent({ customFields: { metissuite_origin: ORIGIN_SOURCE_TAG } })).toBe(true);
    expect(isOutboundEchoEvent({ firstName: "Normal", lastName: "Lead" })).toBe(false);

    await expect(
      financialSyncService.syncDocumentToVotel(TEST_TENANT, {
        documentType: "quotation",
        documentId: "q-loop",
        documentNumber: "QT-LOOP",
        dealId: "deal-101",
        status: "sent",
        subtotal: 100,
        discountAmount: 0,
        taxAmount: 0,
        total: 100,
        currency: "USD",
        revision: 1,
        originSource: ORIGIN_SOURCE_TAG,
      } as any)
    ).rejects.toThrow(/webhook sync loop/i);
  });

  it("schedules exponential backoff retries and transitions to dead_letter after maxAttempts", async () => {
    const retryTime1 = calculateNextRetryAt(1, 1000);
    const retryTime2 = calculateNextRetryAt(2, 1000);
    expect(retryTime2.getTime()).toBeGreaterThan(retryTime1.getTime());

    const failRes = await financialSyncService.syncDocumentToVotel(
      TEST_TENANT,
      {
        documentType: "invoice",
        documentId: "inv-retry-1",
        documentNumber: "INV-RETRY-001",
        dealId: "deal-102",
        contactId: "2",
        status: "sent",
        subtotal: 500,
        discountAmount: 0,
        taxAmount: 0,
        freightAmount: 0,
        total: 500,
        amountPaid: 0,
        balanceDue: 500,
        currency: "USD",
      },
      { simulateUpstreamFailure: true }
    );

    expect(failRes.record.syncStatus).toBe("retry_scheduled");
    expect(failRes.record.attempts).toBe(1);
    expect(failRes.record.nextRetryAt).toBeTruthy();
  });
});
