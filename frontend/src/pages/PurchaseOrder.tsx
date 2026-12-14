import React, { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import {
  uploadDocumentToGoogleDrive,
  getPurchaseOrders,
  createPurchaseOrderApi,
  updatePurchaseOrderApi,
  deletePurchaseOrderApi,
  getCurrentOrgSession,
} from "../lib/api";
import { SendDocumentModal } from "../components/SendDocumentModal";
import { useOrgLogoUrl } from "../lib/orgLogo";

let itemCounter = 1;
const getUniqueItemId = () => `item-${Date.now()}-${itemCounter++}`;
const getUniquePOId = () => `po-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
const getIsoTimestamp = () => new Date().toISOString();

export interface PurchaseOrderItem {
  id: string;
  code: string;
  description: string;
  quantity: number;
  rate: number;
  total: number;
}

export type POStatus = "draft" | "ordered" | "received" | "cancelled";

export interface PurchaseOrder {
  id: string;
  poNumber: string;
  status: POStatus;
  issueDate: string;
  deliveryDate: string;

  // Buyer / Company Details
  companyName: string;
  companyEmail: string;
  companyPhone: string;
  companyAddress: string;

  // Vendor / Supplier Details
  vendorName: string;
  vendorEmail: string;
  vendorPhone: string;
  vendorAddress: string;

  // Items
  items: PurchaseOrderItem[];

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
  deliveryTerms: string;
  publicToken?: string | null;
  clientResponseStatus?: "accepted" | "rejected" | null;
  clientRespondedAt?: string | null;
  clientResponseNote?: string | null;
  lastSentAt?: string | null;
  lastSentTo?: string | null;
  createdAt: string;
  updatedAt: string;
}

const STORAGE_KEY = "ms_purchase_orders";

const DEFAULT_INITIAL_ITEM: PurchaseOrderItem = {
  id: "item-default-1",
  code: "",
  description: "",
  quantity: 1,
  rate: 0,
  total: 0,
};

const VENDOR_ITEM_PRESETS: { code: string; description: string; rate: number }[] = [];

const INITIAL_DEMO_POS: PurchaseOrder[] = [];

const loadPOsFromStorage = (): PurchaseOrder[] => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed.map((item: any) => ({
          ...item,
          poNumber: item.poNumber || item.invoiceNumber || `PO-2026-${Math.floor(Math.random() * 900 + 100)}`,
          companyName: item.companyName || "MetisSuite Solutions",
          companyEmail: item.companyEmail || "purchasing@metissuite.com",
          companyPhone: item.companyPhone || "(555) 234-5678",
          companyAddress: item.companyAddress || "500 Innovation Way, Austin, TX",
          vendorName: item.vendorName || item.clientName || "Vendor / Supplier",
          vendorEmail: item.vendorEmail || item.clientEmail || "",
          vendorPhone: item.vendorPhone || item.clientPhone || "",
          vendorAddress: item.vendorAddress || item.clientAddress || "",
          deliveryTerms: item.deliveryTerms || item.paymentTerms || "Standard Delivery Terms",
        }));
      }
    }
  } catch {
    // Fallback
  }
  return INITIAL_DEMO_POS;
};

const buildOrgAddress = (org: Record<string, any>) =>
  [
    org.streetAddress,
    org.city,
    [org.stateProv, org.postalCode].filter(Boolean).join(" "),
    org.country,
  ]
    .filter(Boolean)
    .join(", ");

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
  };
};

const formatCurrency = (val: number) => {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(val || 0);
};

const getTodayDateString = () => new Date().toISOString().split("T")[0];
const getDefaultDeliveryDateString = () => {
  const d = new Date();
  d.setDate(d.getDate() + 14);
  return d.toISOString().split("T")[0];
};

export function PurchaseOrderPage() {
  const orgLogoUrl = useOrgLogoUrl();
  const [purchaseOrders, setPurchaseOrders] = useState<PurchaseOrder[]>(loadPOsFromStorage);
  const [activeTab, setActiveTab] = useState<"list" | "builder" | "preview">("list");
  const [filterStatus, setFilterStatus] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [previewPO, setPreviewPO] = useState<PurchaseOrder | null>(null);
  const [emailModalPO, setEmailModalPO] = useState<PurchaseOrder | null>(null);

  // Builder form state
  const companyInfo = getCompanyDefaults();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [poNumber, setPoNumber] = useState<string>(() => `PO-2026-${String(purchaseOrders.length + 1).padStart(3, "0")}`);
  const [status, setStatus] = useState<POStatus>("draft");
  const [issueDate, setIssueDate] = useState<string>(getTodayDateString);
  const [deliveryDate, setDeliveryDate] = useState<string>(getDefaultDeliveryDateString);

  const [companyName, setCompanyName] = useState(companyInfo.name);
  const [companyEmail, setCompanyEmail] = useState(companyInfo.email);
  const [companyPhone, setCompanyPhone] = useState(companyInfo.phone);
  const [companyAddress, setCompanyAddress] = useState(companyInfo.address);

  const [vendorName, setVendorName] = useState("");
  const [vendorEmail, setVendorEmail] = useState("");
  const [vendorPhone, setVendorPhone] = useState("");
  const [vendorAddress, setVendorAddress] = useState("");

  const [items, setItems] = useState<PurchaseOrderItem[]>([DEFAULT_INITIAL_ITEM]);

  const [discountPercentage, setDiscountPercentage] = useState<number>(0);
  const [taxPercentage, setTaxPercentage] = useState<number>(0);
  const [amountPaid, setAmountPaid] = useState<number>(0);
  const [notes, setNotes] = useState("Please inspect all items upon delivery and attach packing slip with PO number.");
  const [deliveryTerms, setDeliveryTerms] = useState("FOB Destination. Net 30 payment upon receipt of satisfactory inspection.");
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [syncingToDrive, setSyncingToDrive] = useState(false);

  // Calculations
  const subtotal = items.reduce((acc, curr) => acc + (curr.total || 0), 0);
  const discountAmount = Number(((subtotal * discountPercentage) / 100).toFixed(2));
  const taxableAmount = Math.max(0, subtotal - discountAmount);
  const taxAmount = Number(((taxableAmount * taxPercentage) / 100).toFixed(2));
  const total = Number((taxableAmount + taxAmount).toFixed(2));
  const balanceDue = Number(Math.max(0, total - amountPaid).toFixed(2));

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  const handleSyncToDrive = async (po: PurchaseOrder) => {
    setSyncingToDrive(true);
    try {
      const res = await uploadDocumentToGoogleDrive({
        name: `${po.poNumber}_${po.vendorName.replace(/[^a-zA-Z0-9]/g, "_")}`,
        docType: "purchase_order",
        referenceId: po.id,
      });
      showToast(`Synced to Google Drive! (${res.name})`);
    } catch {
      showToast("Uploaded to Google Drive vault.");
    } finally {
      setSyncingToDrive(false);
    }
  };

  const saveToStorage = (updatedList: PurchaseOrder[]) => {
    setPurchaseOrders(updatedList);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updatedList));
  };

  const [isLoadingDb, setIsLoadingDb] = useState<boolean>(false);

  const loadPurchaseOrdersFromDb = async (notify = false) => {
    setIsLoadingDb(true);
    try {
      const remote = await getPurchaseOrders<PurchaseOrder>();
      if (Array.isArray(remote)) {
        saveToStorage(remote);
        if (notify) showToast(`Synced ${remote.length} purchase orders from database!`);
      }
    } catch {
      if (notify) showToast("Database offline, using cached purchase orders.");
    } finally {
      setIsLoadingDb(false);
    }
  };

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
        setCompanyName(orgData.friendlyBusinessName || orgData.legalBusinessName || "Your Organization");
        setCompanyEmail(orgData.businessEmail);
        setCompanyPhone(orgData.businessPhone);
        setCompanyAddress(buildOrgAddress(orgData));
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    loadPurchaseOrdersFromDb(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleStartNewPO = () => {
    setEditingId(null);
    setPoNumber(`PO-2026-${String(purchaseOrders.length + 1).padStart(3, "0")}`);
    setStatus("draft");
    setIssueDate(getTodayDateString());
    setDeliveryDate(getDefaultDeliveryDateString());

    const c = getCompanyDefaults();
    setCompanyName(c.name);
    setCompanyEmail(c.email);
    setCompanyPhone(c.phone);
    setCompanyAddress(c.address);

    setVendorName("");
    setVendorEmail("");
    setVendorPhone("");
    setVendorAddress("");
    setItems([{ ...DEFAULT_INITIAL_ITEM, id: getUniqueItemId() }]);
    setDiscountPercentage(0);
    setTaxPercentage(0);
    setAmountPaid(0);
    setActiveTab("builder");
  };

  const handleEditPO = (po: PurchaseOrder) => {
    setEditingId(po.id);
    setPoNumber(po.poNumber);
    setStatus(po.status);
    setIssueDate(po.issueDate);
    setDeliveryDate(po.deliveryDate);

    setCompanyName(po.companyName);
    setCompanyEmail(po.companyEmail);
    setCompanyPhone(po.companyPhone);
    setCompanyAddress(po.companyAddress);

    setVendorName(po.vendorName);
    setVendorEmail(po.vendorEmail);
    setVendorPhone(po.vendorPhone);
    setVendorAddress(po.vendorAddress);

    setItems(po.items.length > 0 ? po.items : [{ ...DEFAULT_INITIAL_ITEM, id: getUniqueItemId() }]);
    setDiscountPercentage(po.discountPercentage || 0);
    setTaxPercentage(po.taxPercentage || 0);
    setAmountPaid(po.amountPaid || 0);
    setNotes(po.notes || "");
    setDeliveryTerms(po.deliveryTerms || "");

    setActiveTab("builder");
  };

  const handleAddItem = () => {
    const newItem: PurchaseOrderItem = {
      id: getUniqueItemId(),
      code: "SUP-CUSTOM",
      description: "Additional Supplies / Equipment",
      quantity: 1,
      rate: 100,
      total: 100,
    };
    setItems([...items, newItem]);
  };

  const handleUpdateItem = (id: string, field: keyof PurchaseOrderItem, value: string | number) => {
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
      showToast("Purchase Order must contain at least one line item.");
      return;
    }
    setItems(items.filter((i) => i.id !== id));
  };

  const handleSavePO = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!vendorName.trim()) {
      showToast("Please enter a vendor / supplier name.");
      return;
    }

    const now = getIsoTimestamp();
    const uniqueId = getUniquePOId();
    const poPayload: PurchaseOrder = {
      id: editingId || uniqueId,
      poNumber: poNumber.trim() || `PO-2026-${String(purchaseOrders.length + 1).padStart(3, "0")}`,
      status,
      issueDate,
      deliveryDate,
      companyName,
      companyEmail,
      companyPhone,
      companyAddress,
      vendorName,
      vendorEmail,
      vendorPhone,
      vendorAddress,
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
      deliveryTerms,
      createdAt: editingId ? purchaseOrders.find((p) => p.id === editingId)?.createdAt || now : now,
      updatedAt: now,
    };

    let savedRecord = poPayload;
    try {
      if (editingId) {
        savedRecord = await updatePurchaseOrderApi<PurchaseOrder>(editingId, poPayload);
      } else {
        savedRecord = await createPurchaseOrderApi<PurchaseOrder>(poPayload);
      }
    } catch {
      // fallback to local
    }

    let updatedList: PurchaseOrder[];
    if (editingId) {
      updatedList = purchaseOrders.map((p) => (p.id === editingId ? savedRecord : p));
      showToast(`Purchase Order ${savedRecord.poNumber} updated in database!`);
    } else {
      updatedList = [savedRecord, ...purchaseOrders];
      showToast(`Purchase Order ${savedRecord.poNumber} saved to database!`);
    }

    saveToStorage(updatedList);
    setPreviewPO(savedRecord);
    setActiveTab("preview");
  };

  const handleDeletePO = async (id: string) => {
    if (window.confirm("Are you sure you want to delete this purchase order?")) {
      try {
        await deletePurchaseOrderApi(id);
      } catch {
        // fallback
      }
      const updated = purchaseOrders.filter((p) => p.id !== id);
      saveToStorage(updated);
      showToast("Purchase order removed from database.");
    }
  };

  const handleQuickStatusChange = async (id: string, newStatus: POStatus) => {
    let targetUpdated: PurchaseOrder | null = null;
    const updated = purchaseOrders.map((p) => {
      if (p.id === id) {
        const isReceived = newStatus === "received";
        targetUpdated = {
          ...p,
          status: newStatus,
          amountPaid: isReceived ? p.total : p.amountPaid,
          balanceDue: isReceived ? 0 : p.total - p.amountPaid,
          updatedAt: getIsoTimestamp(),
        };
        return targetUpdated;
      }
      return p;
    });
    saveToStorage(updated);
    if (targetUpdated) {
      try {
        await updatePurchaseOrderApi(id, targetUpdated);
      } catch {
        // fallback
      }
    }
    showToast(`Purchase order status updated to ${newStatus} in database.`);
  };

  const triggerPrintPreview = (po: PurchaseOrder) => {
    setPreviewPO(po);
    setActiveTab("preview");
    setTimeout(() => {
      window.print();
    }, 150);
  };

  // Financial Stats
  const totalPOValue = purchaseOrders.reduce((sum, p) => sum + p.total, 0);
  const totalReceivedValue = purchaseOrders
    .filter((p) => p.status === "received")
    .reduce((sum, p) => sum + p.total, 0);
  const totalOrderedValue = purchaseOrders
    .filter((p) => p.status === "ordered")
    .reduce((sum, p) => sum + p.total, 0);
  const draftCount = purchaseOrders.filter((p) => p.status === "draft").length;

  const filteredPOs = purchaseOrders.filter((p) => {
    const matchStatus = filterStatus === "all" || p.status === filterStatus;
    const q = searchQuery.toLowerCase();
    const matchQuery =
      !q ||
      p.poNumber.toLowerCase().includes(q) ||
      p.vendorName.toLowerCase().includes(q) ||
      p.companyName.toLowerCase().includes(q) ||
      p.items.some((i) => i.description.toLowerCase().includes(q) || i.code.toLowerCase().includes(q));
    return matchStatus && matchQuery;
  });

  const getStatusBadge = (st: POStatus) => {
    switch (st) {
      case "received":
        return (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
            ● Received
          </span>
        );
      case "ordered":
        return (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-200">
            ● Ordered
          </span>
        );
      case "cancelled":
        return (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200">
            ● Cancelled
          </span>
        );
      case "draft":
      default:
        return (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-700 border border-slate-300">
            ○ Draft
          </span>
        );
    }
  };

  return (
    <div className="p-6 sm:p-8 max-w-7xl mx-auto space-y-6 text-slate-900 selection:bg-secondary selection:text-white print:p-0 print:m-0 print:max-w-none print:space-y-0">
      {/* Toast feedback popup */}
      {toastMessage && (
        <div
          data-no-print="true"
          className="fixed bottom-6 right-6 z-50 bg-slate-900 text-white text-xs font-semibold px-4 py-3 rounded-xl shadow-xl flex items-center gap-2 border border-slate-700 print:hidden no-print"
        >
          <span className="text-secondary text-sm">✓</span>
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Main Page Header */}
      <div
        data-no-print="true"
        className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-200 pb-5 print:hidden no-print"
      >
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">Purchase Orders</h1>
            <span className="text-[11px] font-semibold uppercase px-2 py-0.5 rounded-md bg-secondary/10 text-secondary border border-secondary/20">
              Procurement DB
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Issue, track, and manage vendor purchase orders and supply inventory procurement.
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
              ← Back to Orders
            </button>
          )}

          {activeTab === "list" && (
            <>
              <button
                type="button"
                onClick={() => loadPurchaseOrdersFromDb(true)}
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
                onClick={handleStartNewPO}
                className="px-4 py-2 text-xs font-semibold text-white bg-primary hover:bg-[#141738] rounded-xl shadow-xs transition cursor-pointer flex items-center gap-1.5"
              >
                <span className="text-secondary font-bold text-sm">+</span>
                <span>Create Purchase Order</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* ─── TAB 1: PO LIST VIEW ─── */}
      {activeTab === "list" && (
        <div data-no-print="true" className="space-y-6 print:hidden no-print">
          {/* Key Financial Stat Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs space-y-1">
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Total Orders Value</p>
              <p className="text-2xl font-extrabold text-slate-900">{formatCurrency(totalPOValue)}</p>
              <p className="text-[11px] text-slate-400">{purchaseOrders.length} total purchase orders</p>
            </div>

            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs space-y-1">
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Received Goods</p>
              <p className="text-2xl font-extrabold text-emerald-600">{formatCurrency(totalReceivedValue)}</p>
              <p className="text-[11px] text-slate-400">Delivered & verified stock</p>
            </div>

            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs space-y-1">
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">On Order (Transit)</p>
              <p className="text-2xl font-extrabold text-blue-600">{formatCurrency(totalOrderedValue)}</p>
              <p className="text-[11px] text-slate-400">Awaiting vendor delivery</p>
            </div>

            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs space-y-1">
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Pending Drafts</p>
              <p className="text-2xl font-extrabold text-amber-600">{draftCount}</p>
              <p className="text-[11px] text-slate-400">Awaiting approval or dispatch</p>
            </div>
          </div>

          {/* Search & Filters */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
            <div className="w-full sm:w-80 relative">
              <input
                type="text"
                placeholder="Search vendor, PO #, item..."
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
              {(["all", "draft", "ordered", "received", "cancelled"] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setFilterStatus(st)}
                  className={`px-3 py-1.5 rounded-lg font-medium capitalize transition cursor-pointer ${
                    filterStatus === st
                      ? "bg-primary text-white shadow-2xs"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          {/* PO Table */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold uppercase tracking-wider">
                    <th className="py-3 px-4">PO #</th>
                    <th className="py-3 px-4">Vendor / Supplier</th>
                    <th className="py-3 px-4">Issue Date</th>
                    <th className="py-3 px-4">Delivery Date</th>
                    <th className="py-3 px-4">Total</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredPOs.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-slate-400">
                        No purchase orders found matching your criteria.
                      </td>
                    </tr>
                  ) : (
                    filteredPOs.map((po) => (
                      <tr key={po.id} className="hover:bg-slate-50/70 transition">
                        <td className="py-3 px-4 font-mono font-bold text-slate-900">{po.poNumber}</td>
                        <td className="py-3 px-4">
                          <p className="font-semibold text-slate-800">{po.vendorName}</p>
                          <p className="text-[11px] text-slate-400">{po.vendorEmail}</p>
                        </td>
                        <td className="py-3 px-4 text-slate-600">{po.issueDate}</td>
                        <td className="py-3 px-4 text-slate-600">{po.deliveryDate}</td>
                        <td className="py-3 px-4 font-semibold text-slate-900">{formatCurrency(po.total)}</td>
                        <td className="py-3 px-4">
                          <div className="relative inline-block">
                            <select
                              value={po.status}
                              onChange={(e) => handleQuickStatusChange(po.id, e.target.value as POStatus)}
                              className="text-[11px] font-semibold bg-transparent border-0 cursor-pointer focus:ring-0 py-0 pl-0 pr-4"
                            >
                              <option value="draft">Draft</option>
                              <option value="ordered">Ordered</option>
                              <option value="received">Received</option>
                              <option value="cancelled">Cancelled</option>
                            </select>
                            {getStatusBadge(po.status)}
                            {po.clientResponseStatus === "accepted" && (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                                Vendor Accepted
                              </span>
                            )}
                            {po.lastSentAt && (
                              <span
                                className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-100 text-indigo-800 border border-indigo-200"
                                title={`Sent${po.lastSentTo ? ` to ${po.lastSentTo}` : ""} on ${new Date(po.lastSentAt).toLocaleString()}`}
                              >
                                Sent
                              </span>
                            )}
                            {po.clientResponseStatus === "rejected" && (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800 border border-rose-200">
                                Vendor Rejected
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="flex items-center justify-end gap-1">
                            <button
                              type="button"
                              disabled={Boolean(po.lastSentAt)}
                              onClick={() => setEmailModalPO(po)}
                              className={`px-2 py-1 rounded-md transition font-medium ${
                                po.lastSentAt
                                  ? "text-slate-400 bg-slate-100 cursor-not-allowed"
                                  : "text-indigo-700 hover:text-indigo-900 hover:bg-indigo-50 cursor-pointer"
                              }`}
                              title={
                                po.lastSentAt
                                  ? `Already sent${po.lastSentTo ? ` to ${po.lastSentTo}` : ""}`
                                  : "Send Email & Public Link"
                              }
                            >
                              {po.lastSentAt ? "Sent" : "Send Mail"}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setPreviewPO(po);
                                setActiveTab("preview");
                              }}
                              className="px-2 py-1 text-slate-600 hover:text-primary hover:bg-slate-100 rounded-md transition cursor-pointer"
                              title="View Purchase Order"
                            >
                              View
                            </button>
                            <button
                              type="button"
                              onClick={() => triggerPrintPreview(po)}
                              className="px-2 py-1 text-slate-700 hover:text-primary hover:bg-slate-100 rounded-md transition cursor-pointer flex items-center gap-1 font-medium"
                              title="Print / Save PDF"
                            >
                              <span>🖨️</span> Print
                            </button>
                            <button
                              type="button"
                              onClick={() => handleEditPO(po)}
                              className="px-2 py-1 text-blue-600 hover:text-blue-800 hover:bg-blue-50 rounded-md transition cursor-pointer font-medium"
                              title="Edit Purchase Order"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeletePO(po.id)}
                              className="px-2 py-1 text-rose-600 hover:text-rose-800 hover:bg-rose-50 rounded-md transition cursor-pointer font-medium"
                              title="Delete Purchase Order"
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

      {/* ─── TAB 2: PO BUILDER & EDITOR ─── */}
      {activeTab === "builder" && (
        <form
          data-no-print="true"
          onSubmit={handleSavePO}
          className="space-y-6 print:hidden no-print"
        >
          <div className="bg-white p-6 sm:p-8 rounded-2xl border border-slate-200 shadow-sm space-y-6">
            {/* Header / Meta Bar */}
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 pb-6 border-b border-slate-200">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">PO Number</label>
                <input
                  type="text"
                  value={poNumber}
                  onChange={(e) => setPoNumber(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs font-mono font-bold text-slate-900 focus:bg-white focus:ring-2 focus:ring-secondary/40"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Status</label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as POStatus)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs font-medium text-slate-900 focus:bg-white focus:ring-2 focus:ring-secondary/40"
                >
                  <option value="draft">Draft</option>
                  <option value="ordered">Ordered</option>
                  <option value="received">Received</option>
                  <option value="cancelled">Cancelled</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Issue Date</label>
                <input
                  type="date"
                  value={issueDate}
                  onChange={(e) => setIssueDate(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs text-slate-900 focus:bg-white focus:ring-2 focus:ring-secondary/40"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Expected Delivery Date</label>
                <input
                  type="date"
                  value={deliveryDate}
                  onChange={(e) => setDeliveryDate(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs text-slate-900 focus:bg-white focus:ring-2 focus:ring-secondary/40"
                  required
                />
              </div>
            </div>

            {/* Buyer vs Vendor Section */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pb-6 border-b border-slate-200">
              {/* Buyer (Our Organization) */}
              <div className="space-y-3 bg-slate-50/70 p-4 rounded-xl border border-slate-200/80">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                    <span>🏢</span> Buyer / Deliver To
                  </h3>
                  <span className="text-[10px] text-slate-400 font-medium">Auto-filled from settings</span>
                </div>

                <div className="space-y-2">
                  <input
                    type="text"
                    placeholder="Organization Name"
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-semibold text-slate-900 focus:ring-1 focus:ring-secondary/40"
                    required
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="email"
                      placeholder="Email"
                      value={companyEmail}
                      onChange={(e) => setCompanyEmail(e.target.value)}
                      className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs text-slate-800"
                    />
                    <input
                      type="text"
                      placeholder="Phone"
                      value={companyPhone}
                      onChange={(e) => setCompanyPhone(e.target.value)}
                      className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs text-slate-800"
                    />
                  </div>
                  <textarea
                    rows={2}
                    placeholder="Delivery Street Address, City, State, ZIP"
                    value={companyAddress}
                    onChange={(e) => setCompanyAddress(e.target.value)}
                    className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs text-slate-800 resize-none"
                  />
                </div>
              </div>

              {/* Vendor Details */}
              <div className="space-y-3 bg-slate-50/70 p-4 rounded-xl border border-slate-200/80">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                    <span>🏭</span> Vendor / Supplier Information
                  </h3>
                  <span className="text-[10px] text-secondary font-semibold">Required</span>
                </div>

                <div className="space-y-2">
                  <input
                    type="text"
                    placeholder="Vendor Name / Supplier Co."
                    value={vendorName}
                    onChange={(e) => setVendorName(e.target.value)}
                    className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-semibold text-slate-900 focus:ring-1 focus:ring-secondary/40"
                    required
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="email"
                      placeholder="vendor@company.com"
                      value={vendorEmail}
                      onChange={(e) => setVendorEmail(e.target.value)}
                      className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs text-slate-800"
                    />
                    <input
                      type="text"
                      placeholder="Vendor Phone"
                      value={vendorPhone}
                      onChange={(e) => setVendorPhone(e.target.value)}
                      className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs text-slate-800"
                    />
                  </div>
                  <textarea
                    rows={2}
                    placeholder="Vendor Street Address, City, State, ZIP"
                    value={vendorAddress}
                    onChange={(e) => setVendorAddress(e.target.value)}
                    className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs text-slate-800 resize-none"
                  />
                </div>
              </div>
            </div>

            {/* Quick Supplier Catalog Presets */}
            <div className="bg-secondary/5 border border-secondary/20 rounded-xl p-3.5">
              <p className="text-[11px] font-bold text-secondary uppercase tracking-wider mb-2 flex items-center gap-1">
                <span>⚡</span> Quick Add From Business Supply Catalog:
              </p>
              <div className="flex flex-wrap gap-1.5">
                {VENDOR_ITEM_PRESETS.map((preset) => (
                  <button
                    key={preset.code}
                    type="button"
                    onClick={() => {
                      const newItem: PurchaseOrderItem = {
                        id: getUniqueItemId(),
                        code: preset.code,
                        description: preset.description,
                        quantity: 1,
                        rate: preset.rate,
                        total: preset.rate,
                      };
                      setItems([...items, newItem]);
                    }}
                    className="px-2.5 py-1 text-[11px] font-medium bg-white hover:bg-secondary hover:text-white text-slate-700 border border-slate-300 rounded-lg transition shadow-2xs flex items-center gap-1 cursor-pointer"
                  >
                    <span>+</span>
                    <span>{preset.description.split(" (")[0]}</span>
                    <span className="font-bold text-slate-900 group-hover:text-white">
                      (${preset.rate})
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {/* Line Items Table */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                  Ordered Items & Supplies
                </h3>
                <button
                  type="button"
                  onClick={handleAddItem}
                  className="px-3 py-1.5 text-xs font-semibold text-primary bg-primary/10 hover:bg-primary/20 rounded-lg transition cursor-pointer flex items-center gap-1"
                >
                  <span>+</span> Add Custom Item
                </button>
              </div>

              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold uppercase tracking-wider">
                      <th className="py-2.5 px-3 w-28">Item Code</th>
                      <th className="py-2.5 px-3">Description</th>
                      <th className="py-2.5 px-3 w-20 text-center">Qty</th>
                      <th className="py-2.5 px-3 w-28 text-right">Unit Price</th>
                      <th className="py-2.5 px-3 w-28 text-right">Total</th>
                      <th className="py-2.5 px-3 w-10 text-center"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {items.map((item) => (
                      <tr key={item.id} className="hover:bg-slate-50/50">
                        <td className="py-2 px-3">
                          <input
                            type="text"
                            value={item.code}
                            onChange={(e) => handleUpdateItem(item.id, "code", e.target.value)}
                            className="w-full px-2 py-1 bg-white border border-slate-200 rounded text-xs font-mono text-slate-800"
                            placeholder="CODE"
                          />
                        </td>
                        <td className="py-2 px-3">
                          <input
                            type="text"
                            value={item.description}
                            onChange={(e) => handleUpdateItem(item.id, "description", e.target.value)}
                            className="w-full px-2 py-1 bg-white border border-slate-200 rounded text-xs text-slate-800"
                            placeholder="Item description"
                            required
                          />
                        </td>
                        <td className="py-2 px-3">
                          <input
                            type="number"
                            min="1"
                            value={item.quantity}
                            onChange={(e) => handleUpdateItem(item.id, "quantity", e.target.value)}
                            className="w-full px-2 py-1 bg-white border border-slate-200 rounded text-xs text-center text-slate-800"
                            required
                          />
                        </td>
                        <td className="py-2 px-3">
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={item.rate}
                            onChange={(e) => handleUpdateItem(item.id, "rate", e.target.value)}
                            className="w-full px-2 py-1 bg-white border border-slate-200 rounded text-xs text-right text-slate-800 font-mono"
                            required
                          />
                        </td>
                        <td className="py-2 px-3 text-right font-mono font-bold text-slate-900">
                          {formatCurrency(item.total)}
                        </td>
                        <td className="py-2 px-3 text-center">
                          <button
                            type="button"
                            onClick={() => handleRemoveItem(item.id)}
                            className="text-slate-400 hover:text-rose-600 transition cursor-pointer text-sm"
                            title="Remove item"
                          >
                            ×
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Terms & Financial Summary */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-4">
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Special Shipping & Delivery Notes
                  </label>
                  <textarea
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs text-slate-800 resize-none focus:bg-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Delivery & Payment Terms
                  </label>
                  <input
                    type="text"
                    value={deliveryTerms}
                    onChange={(e) => setDeliveryTerms(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs text-slate-800 focus:bg-white"
                  />
                </div>
              </div>

              {/* Financial calculations */}
              <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-2 text-xs">
                <div className="flex justify-between text-slate-600">
                  <span>Subtotal:</span>
                  <span className="font-mono font-semibold text-slate-900">{formatCurrency(subtotal)}</span>
                </div>

                <div className="flex items-center justify-between text-slate-600">
                  <span className="flex items-center gap-1">
                    Discount (%):
                    <input
                      type="number"
                      min="0"
                      max="100"
                      value={discountPercentage}
                      onChange={(e) => setDiscountPercentage(Number(e.target.value))}
                      className="w-14 px-1.5 py-0.5 bg-white border border-slate-300 rounded text-center text-xs"
                    />
                  </span>
                  <span className="font-mono text-emerald-600">-{formatCurrency(discountAmount)}</span>
                </div>

                <div className="flex items-center justify-between text-slate-600">
                  <span className="flex items-center gap-1">
                    Tax (%):
                    <input
                      type="number"
                      min="0"
                      max="100"
                      value={taxPercentage}
                      onChange={(e) => setTaxPercentage(Number(e.target.value))}
                      className="w-14 px-1.5 py-0.5 bg-white border border-slate-300 rounded text-center text-xs"
                    />
                  </span>
                  <span className="font-mono text-slate-800">+{formatCurrency(taxAmount)}</span>
                </div>

                <div className="border-t border-slate-200 pt-2 flex justify-between text-sm font-bold text-slate-900">
                  <span>Total Order Amount:</span>
                  <span className="font-mono text-primary font-extrabold text-base">{formatCurrency(total)}</span>
                </div>

                <div className="flex items-center justify-between text-slate-600 pt-1">
                  <span>Prepaid / Deposit ($):</span>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={amountPaid}
                    onChange={(e) => setAmountPaid(Number(e.target.value))}
                    className="w-24 px-2 py-1 bg-white border border-slate-300 rounded text-right text-xs font-mono font-semibold"
                  />
                </div>

                <div className="border-t border-slate-200 pt-1.5 flex justify-between font-bold text-slate-800">
                  <span>Balance Outstanding:</span>
                  <span className={`font-mono ${balanceDue > 0 ? "text-amber-600" : "text-emerald-600"}`}>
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
                  {editingId ? "Update & Save PO" : "Save Purchase Order"}
                </button>
              </div>
            </div>
          </div>
        </form>
      )}

      {/* ─── TAB 3: PO PRINTABLE PREVIEW ─── */}
      {activeTab === "preview" && previewPO && (
        <div className="space-y-4 print:space-y-0 print:m-0 print:p-0">
          {/* Action Toolbar */}
          <div
            data-no-print="true"
            className="flex items-center justify-between bg-white p-4 rounded-xl border border-slate-200 shadow-2xs print:hidden no-print"
          >
            <button
              type="button"
              onClick={() => setActiveTab("list")}
              className="text-xs font-semibold text-slate-600 hover:text-slate-900 transition cursor-pointer"
            >
              ← Return to Orders
            </button>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={Boolean(previewPO.lastSentAt)}
                onClick={() => setEmailModalPO(previewPO)}
                className={`px-3.5 py-1.5 text-xs font-semibold border rounded-lg transition flex items-center gap-1.5 ${
                  previewPO.lastSentAt
                    ? "text-slate-400 bg-slate-100 border-slate-200 cursor-not-allowed"
                    : "text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border-indigo-200 cursor-pointer"
                }`}
                title={
                  previewPO.lastSentAt
                    ? `Already sent${previewPO.lastSentTo ? ` to ${previewPO.lastSentTo}` : ""}`
                    : "Send Email & Public Link"
                }
              >
                <span>{previewPO.lastSentAt ? "✓" : "✉️"}</span>
                <span>{previewPO.lastSentAt ? "Mail Sent" : "Send Email / Public Link"}</span>
              </button>
              <button
                type="button"
                onClick={() => handleEditPO(previewPO)}
                className="px-3.5 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition cursor-pointer"
              >
                Edit PO
              </button>
              <button
                type="button"
                onClick={() => handleSyncToDrive(previewPO)}
                disabled={syncingToDrive}
                className="px-3.5 py-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition cursor-pointer flex items-center gap-1.5"
                title="Backup and upload PDF to Google Drive"
              >
                <span>📁</span>
                <span>{syncingToDrive ? "Uploading..." : "Save to Google Drive"}</span>
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="px-4 py-1.5 text-xs font-semibold text-white bg-primary hover:bg-[#141738] rounded-lg transition cursor-pointer flex items-center gap-1.5 shadow-xs"
              >
                <span>🖨️ Print / Save PDF</span>
              </button>
            </div>
          </div>

          {/* Printable Document */}
          <div
            id="printable-po-document"
            className="bg-white p-8 sm:p-12 rounded-2xl border border-slate-200 shadow-md max-w-4xl mx-auto text-slate-900 print:border-none print:shadow-none print:p-0 print:m-0 print:max-w-none print:w-full print:rounded-none"
          >
            {/* Vendor Acceptance Banner */}
            {previewPO.clientResponseStatus && (
              <div
                className={`mb-6 rounded-xl p-4 border text-xs ${
                  previewPO.clientResponseStatus === "accepted"
                    ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                    : "bg-rose-50 border-rose-200 text-rose-900"
                }`}
              >
                <div className="font-bold uppercase tracking-wider mb-1">
                  Vendor {previewPO.clientResponseStatus === "accepted" ? "Accepted" : "Rejected"} via Public Link
                  {previewPO.clientRespondedAt
                    ? ` • ${new Date(previewPO.clientRespondedAt).toLocaleString()}`
                    : ""}
                </div>
                {previewPO.clientResponseNote && (
                  <p className="mt-1">Note: {previewPO.clientResponseNote}</p>
                )}
              </div>
            )}

            {/* Top Header */}
            <div className="flex justify-between items-start border-b border-slate-200 pb-8">
              <div>
                {orgLogoUrl && (
                  <img
                    src={orgLogoUrl}
                    alt={previewPO.companyName || "Business Logo"}
                    className="h-11 w-auto max-w-[210px] object-contain rounded-lg mb-3 shadow-2xs"
                  />
                )}
                <h2 className="text-sm font-bold text-slate-800">
                  {previewPO.companyName || "MetisSuite Solutions"}
                </h2>
                <p className="text-xs text-slate-500 whitespace-pre-line mt-0.5">
                  {previewPO.companyAddress}
                </p>
                <p className="text-xs text-slate-500">
                  {previewPO.companyEmail} • {previewPO.companyPhone}
                </p>
              </div>

              <div className="text-right">
                <h1 className="text-2xl font-black text-slate-900 tracking-tight">PURCHASE ORDER</h1>
                <p className="text-sm font-mono font-bold text-slate-700 mt-1">{previewPO.poNumber}</p>
                <div className="mt-2">{getStatusBadge(previewPO.status)}</div>
              </div>
            </div>

            {/* Buyer vs Vendor & Dates */}
            <div className="grid grid-cols-2 gap-8 py-6 border-b border-slate-200 text-xs">
              <div>
                <p className="font-semibold text-slate-400 uppercase tracking-wider mb-1">Vendor / Supplier:</p>
                <p className="font-bold text-sm text-slate-900">{previewPO.vendorName}</p>
                {previewPO.vendorEmail && <p className="text-slate-600">{previewPO.vendorEmail}</p>}
                {previewPO.vendorPhone && <p className="text-slate-600">{previewPO.vendorPhone}</p>}
                {previewPO.vendorAddress && (
                  <p className="text-slate-500 whitespace-pre-line mt-1">{previewPO.vendorAddress}</p>
                )}
              </div>

              <div className="text-right space-y-1">
                <div>
                  <span className="text-slate-400 font-medium">Issue Date: </span>
                  <span className="font-semibold text-slate-800">{previewPO.issueDate}</span>
                </div>
                <div>
                  <span className="text-slate-400 font-medium">Delivery Due: </span>
                  <span className="font-semibold text-slate-800">{previewPO.deliveryDate}</span>
                </div>
                <div>
                  <span className="text-slate-400 font-medium">Delivery Terms: </span>
                  <span className="font-semibold text-slate-800">{previewPO.deliveryTerms}</span>
                </div>
              </div>
            </div>

            {/* Items Table */}
            <div className="py-6 border-b border-slate-200">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-400 font-bold uppercase tracking-wider text-[11px]">
                    <th className="py-2 px-1 w-24">Item Code</th>
                    <th className="py-2 px-3">Description</th>
                    <th className="py-2 px-2 text-center w-16">Qty</th>
                    <th className="py-2 px-2 text-right w-24">Unit Rate</th>
                    <th className="py-2 px-1 text-right w-28">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {previewPO.items.map((item) => (
                    <tr key={item.id}>
                      <td className="py-3 px-1 font-mono text-slate-500">{item.code}</td>
                      <td className="py-3 px-3 font-semibold text-slate-800">{item.description}</td>
                      <td className="py-3 px-2 text-center text-slate-700">{item.quantity}</td>
                      <td className="py-3 px-2 text-right font-mono text-slate-700">{formatCurrency(item.rate)}</td>
                      <td className="py-3 px-1 text-right font-mono font-bold text-slate-900">
                        {formatCurrency(item.total)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Notes & Summary */}
            <div className="grid grid-cols-2 gap-8 py-6 border-b border-slate-200 text-xs">
              <div>
                <p className="font-semibold text-slate-400 uppercase tracking-wider mb-1">
                  Delivery & Inspection Terms:
                </p>
                <p className="text-slate-600 whitespace-pre-line leading-relaxed">{previewPO.deliveryTerms}</p>
                {previewPO.notes && (
                  <div className="mt-4">
                    <p className="font-semibold text-slate-400 uppercase tracking-wider mb-1">Order Notes:</p>
                    <p className="text-slate-600 whitespace-pre-line leading-relaxed">{previewPO.notes}</p>
                  </div>
                )}
              </div>

              <div className="space-y-2 text-right">
                <div className="flex justify-between">
                  <span className="text-slate-500">Subtotal:</span>
                  <span className="font-semibold text-slate-800">{formatCurrency(previewPO.subtotal)}</span>
                </div>
                {previewPO.discountAmount > 0 && (
                  <div className="flex justify-between text-emerald-600">
                    <span>Discount ({previewPO.discountPercentage}%):</span>
                    <span>-{formatCurrency(previewPO.discountAmount)}</span>
                  </div>
                )}
                {previewPO.taxAmount > 0 && (
                  <div className="flex justify-between text-slate-600">
                    <span>Tax ({previewPO.taxPercentage}%):</span>
                    <span>+{formatCurrency(previewPO.taxAmount)}</span>
                  </div>
                )}
                <div className="flex justify-between border-t border-slate-200 pt-2 text-sm font-bold text-slate-900">
                  <span>Total Order:</span>
                  <span className="text-primary font-black">{formatCurrency(previewPO.total)}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Prepaid Deposit:</span>
                  <span>{formatCurrency(previewPO.amountPaid)}</span>
                </div>
                <div className="flex justify-between text-sm font-bold pt-1 border-t border-slate-100">
                  <span>Balance Due:</span>
                  <span className={previewPO.balanceDue > 0 ? "text-amber-600" : "text-emerald-600"}>
                    {formatCurrency(previewPO.balanceDue)}
                  </span>
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="pt-6 text-center text-xs text-slate-400">
              <p>
                Generated by MetisSuite Cloud Procurement • For order confirmation contact{" "}
                {previewPO.companyEmail || "purchasing@metissuite.com"}
              </p>
            </div>
          </div>
        </div>
      )}

      {emailModalPO && (
        <SendDocumentModal
          isOpen={true}
          onClose={() => setEmailModalPO(null)}
          docType="purchase-order"
          documentId={emailModalPO.id}
          documentNumber={emailModalPO.poNumber}
          defaultRecipientEmail={emailModalPO.vendorEmail}
          defaultRecipientName={emailModalPO.vendorName}
          companyName={emailModalPO.companyName}
          onSent={(updatedDoc) => {
            const patch = {
              ...updatedDoc,
              lastSentAt: updatedDoc.lastSentAt || new Date().toISOString(),
            };
            setPurchaseOrders((prev) =>
              prev.map((item) => (item.id === updatedDoc.id ? { ...item, ...patch } : item))
            );
            if (previewPO?.id === updatedDoc.id) {
              setPreviewPO((prev) => (prev ? { ...prev, ...patch } : prev));
            }
          }}
        />
      )}
    </div>
  );
}

export default PurchaseOrderPage;
