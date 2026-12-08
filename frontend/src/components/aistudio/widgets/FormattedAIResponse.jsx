import React, { useMemo } from "react";
const ReactMarkdown = ({ children }) => <div className="prose max-w-none text-slate-800 whitespace-pre-wrap">{children}</div>;
const remarkGfm = () => {};
import ERPDataTable, { formatCurrency, formatDate } from "./ERPDataTable";
import MetricCard from "./MetricCard";
import StatusBadge from "./StatusBadge";
import {
  FileText,
  DollarSign,
  Calendar,
  Layers,
  ChevronDown,
  Info,
  CheckCircle2,
  Copy,
  Check,
} from "lucide-react";

/**
 * Custom table component replacing raw HTML <table> inside ReactMarkdown.
 * Adds sticky headers, horizontal scrolling, zebra striping, currency/badge awareness,
 * and responsive overflow container.
 */
const CustomMarkdownTable = ({ children, ...props }) => {
  return (
    <div className="w-full my-3 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 shadow-xs overflow-hidden">
      <div className="overflow-x-auto max-w-full">
        <table className="w-full text-left border-collapse text-xs divide-y divide-gray-200 dark:divide-gray-700" {...props}>
          {children}
        </table>
      </div>
    </div>
  );
};

const CustomMarkdownThead = ({ children, ...props }) => (
  <thead className="bg-gray-50/90 dark:bg-gray-900/60 text-gray-700 dark:text-gray-300 font-bold sticky top-0 z-10" {...props}>
    {children}
  </thead>
);

const CustomMarkdownTh = ({ children, ...props }) => {
  const text = String(children || "").toLowerCase();
  const isRight =
    text.includes("amount") ||
    text.includes("total") ||
    text.includes("balance") ||
    text.includes("price") ||
    text.includes("rate") ||
    text.includes("cost") ||
    text.includes("qty");

  const isCenter = text.includes("status") || text.includes("action");

  return (
    <th
      className={`px-3.5 py-2.5 text-[11px] uppercase tracking-wider font-bold whitespace-nowrap ${
        isRight ? "text-right" : isCenter ? "text-center" : "text-left"
      }`}
      {...props}
    >
      {children}
    </th>
  );
};

const CustomMarkdownTd = ({ children, ...props }) => {
  const text = String(children?.props?.children || children || "");
  const lower = text.toLowerCase().trim();

  // Check if cell is an amount / currency
  const isCurrency =
    /^[₹$€£]\s*[0-9,]+(\.[0-9]{2})?$/.test(text) ||
    /^(INR|USD|EUR)\s*[0-9,]+/.test(text) ||
    /^[0-9,]+\.[0-9]{2}$/.test(text);

  // Check if cell is a recognizable status
  const isKnownStatus = [
    "paid",
    "unpaid",
    "overdue",
    "pending",
    "partially paid",
    "draft",
    "sent",
    "approved",
    "active",
    "completed",
    "void",
  ].includes(lower);

  if (isKnownStatus) {
    return (
      <td className="px-3.5 py-2 text-center whitespace-nowrap" {...props}>
        <StatusBadge status={lower} />
      </td>
    );
  }

  if (isCurrency) {
    return (
      <td className="px-3.5 py-2 text-right font-mono font-semibold text-gray-900 dark:text-gray-100 whitespace-nowrap" {...props}>
        {children}
      </td>
    );
  }

  return (
    <td className="px-3.5 py-2 whitespace-nowrap text-gray-700 dark:text-gray-300 text-xs" {...props}>
      {children}
    </td>
  );
};

const CustomMarkdownTr = ({ children, ...props }) => (
  <tr className="hover:bg-teal-50/20 dark:hover:bg-teal-950/10 transition-colors border-b border-gray-100 dark:border-gray-800/80" {...props}>
    {children}
  </tr>
);

/**
 * FormattedAIResponse: Top-level renderer for Lyra conversational responses.
 * Detects structured ERP data, Markdown tables, KPI metrics, lists, and formats them cleanly.
 */
export const FormattedAIResponse = ({ content, toolCalls = [], currency = "INR", className = "" }) => {
  // Check if toolCalls contained structured tabular data (e.g. get_zoho_invoices)
  const structuredErpTables = useMemo(() => {
    if (!Array.isArray(toolCalls) || toolCalls.length === 0) return [];
    const tables = [];

    for (const tc of toolCalls) {
      const output = tc.output || tc.data || tc.args?.output;
      if (!output) continue;

      // Detect Zoho Invoices
      if (Array.isArray(output.invoices) && output.invoices.length > 0) {
        tables.push({
          id: `zoho_invoices_${tc.tool || "tool"}`,
          title: "Zoho Books — Customer Invoices",
          subtitle: output.connectedOrganization
            ? `Organization: ${output.connectedOrganization} • ${output.totalInvoicesFound || output.invoices.length} Invoices`
            : "Live ERP Invoices",
          summaryKpis: [
            {
              label: "Total Invoices",
              value: output.totalInvoicesFound || output.invoices.length,
            },
            {
              label: "Pending Balance",
              value: formatCurrency(output.totalPendingBalance || 0, currency),
              variant: output.totalPendingBalance > 0 ? "amber" : "emerald",
            },
          ],
          columns: [
            { key: "invoice_number", label: "Invoice #", type: "text" },
            { key: "customer_name", label: "Customer", type: "text" },
            { key: "date", label: "Invoice Date", type: "date" },
            { key: "due_date", label: "Due Date", type: "date" },
            { key: "total", label: "Total Amount", type: "currency", align: "right" },
            { key: "balance", label: "Balance Due", type: "currency", align: "right" },
            { key: "status", label: "Status", type: "badge", align: "center" },
          ],
          rows: output.invoices,
        });
      }

      // Detect Zoho CRM Contacts
      if (Array.isArray(output.contacts) && output.contacts.length > 0) {
        tables.push({
          id: `zoho_contacts_${tc.tool || "tool"}`,
          title: "Zoho CRM — Contacts",
          subtitle: `Total Contacts: ${output.totalContacts || output.contacts.length}`,
          summaryKpis: [
            {
              label: "Total Contacts",
              value: output.totalContacts || output.contacts.length,
            },
          ],
          columns: [
            { key: "name", label: "Contact Name", type: "text" },
            { key: "email", label: "Email", type: "text" },
            { key: "phone", label: "Phone", type: "text" },
            { key: "account_name", label: "Account / Company", type: "text" },
          ],
          rows: output.contacts,
        });
      }

      // Detect Zoho CRM Leads
      if (Array.isArray(output.leads) && output.leads.length > 0) {
        tables.push({
          id: `zoho_leads_${tc.tool || "tool"}`,
          title: "Zoho CRM — Leads",
          subtitle: `Total Leads: ${output.totalLeads || output.leads.length}`,
          summaryKpis: [
            {
              label: "Total Leads",
              value: output.totalLeads || output.leads.length,
            },
          ],
          columns: [
            { key: "name", label: "Lead Name", type: "text" },
            { key: "company", label: "Company", type: "text" },
            { key: "email", label: "Email", type: "text" },
            { key: "phone", label: "Phone", type: "text" },
            { key: "lead_status", label: "Status", type: "badge", align: "center" },
          ],
          rows: output.leads,
        });
      }

      // Detect Zoho CRM Deals
      if (Array.isArray(output.deals) && output.deals.length > 0) {
        tables.push({
          id: `zoho_deals_${tc.tool || "tool"}`,
          title: "Zoho CRM — Deals Pipeline",
          subtitle: `Total Opportunities: ${output.totalDeals || output.deals.length}`,
          summaryKpis: [
            {
              label: "Total Deals",
              value: output.totalDeals || output.deals.length,
            },
          ],
          columns: [
            { key: "deal_name", label: "Deal Name", type: "text" },
            { key: "account_name", label: "Account", type: "text" },
            { key: "stage", label: "Stage", type: "badge", align: "center" },
            { key: "amount", label: "Deal Value", type: "currency", align: "right" },
            { key: "closing_date", label: "Closing Date", type: "date" },
          ],
          rows: output.deals,
        });
      }

      // Detect Generic ERP items list
      if (Array.isArray(output.items) && output.items.length > 0) {
        tables.push({
          id: `erp_items_${tc.tool || "tool"}`,
          title: `${output.module || "ERP"} Records`,
          rows: output.items,
        });
      }
    }

    return tables;
  }, [toolCalls, currency]);

  const markdownComponents = useMemo(
    () => ({
      table: CustomMarkdownTable,
      thead: CustomMarkdownThead,
      th: CustomMarkdownTh,
      td: CustomMarkdownTd,
      tr: CustomMarkdownTr,
      h1: ({ children }) => (
        <h1 className="text-base font-bold text-gray-900 dark:text-white mt-3 mb-1.5 pb-1 border-b border-gray-100 dark:border-gray-800">
          {children}
        </h1>
      ),
      h2: ({ children }) => (
        <h2 className="text-sm font-bold text-gray-900 dark:text-white mt-2.5 mb-1 text-teal-800 dark:text-teal-300">
          {children}
        </h2>
      ),
      h3: ({ children }) => (
        <h3 className="text-xs font-bold uppercase tracking-wide text-gray-700 dark:text-gray-300 mt-2 mb-1">
          {children}
        </h3>
      ),
      p: ({ children }) => (
        <p className="my-1.5 leading-relaxed text-gray-800 dark:text-gray-200 text-xs sm:text-sm">
          {children}
        </p>
      ),
      ul: ({ children }) => (
        <ul className="my-2 space-y-1 pl-4 list-disc marker:text-teal-500 text-xs sm:text-sm">
          {children}
        </ul>
      ),
      ol: ({ children }) => (
        <ol className="my-2 space-y-1 pl-4 list-decimal marker:text-teal-600 text-xs sm:text-sm">
          {children}
        </ol>
      ),
      li: ({ children }) => (
        <li className="leading-relaxed text-gray-700 dark:text-gray-300">
          {children}
        </li>
      ),
      blockquote: ({ children }) => (
        <blockquote className="my-2 border-l-2 border-teal-500 bg-teal-50/40 dark:bg-teal-950/20 px-3 py-1.5 text-xs text-teal-900 dark:text-teal-200 rounded-r-lg">
          {children}
        </blockquote>
      ),
      code: ({ inline, className, children, ...props }) => {
        if (inline) {
          return (
            <code className="px-1.5 py-0.5 rounded-md bg-gray-100 dark:bg-gray-800 font-mono text-[11px] text-teal-700 dark:text-teal-300 border border-gray-200 dark:border-gray-700" {...props}>
              {children}
            </code>
          );
        }
        return (
          <div className="my-2 rounded-xl bg-gray-900 text-gray-100 p-3 overflow-x-auto font-mono text-xs shadow-xs border border-gray-800">
            <pre {...props}>{children}</pre>
          </div>
        );
      },
    }),
    []
  );

  return (
    <div className={`space-y-3 ${className}`}>
      {/* If tool calls returned structured ERP dataset, render dedicated ERP Table */}
      {structuredErpTables.length > 0 && (
        <div className="space-y-3">
          {structuredErpTables.map((tbl) => (
            <div key={tbl.id} className="space-y-2">
              {tbl.summaryKpis && tbl.summaryKpis.length > 0 && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {tbl.summaryKpis.map((kpi, kIdx) => (
                    <MetricCard
                      key={kIdx}
                      label={kpi.label}
                      value={kpi.value}
                      variant={kpi.variant || "default"}
                    />
                  ))}
                </div>
              )}
              <ERPDataTable
                title={tbl.title}
                subtitle={tbl.subtitle}
                columns={tbl.columns}
                rows={tbl.rows}
                currency={currency}
              />
            </div>
          ))}
        </div>
      )}

      {/* Primary Markdown Content with ERP Table Enhancements */}
      {content && (
        <div className="prose prose-sm dark:prose-invert max-w-none">
          <ReactMarkdown remarkPlugins={[remarkGfm]} components={markdownComponents}>
            {content}
          </ReactMarkdown>
        </div>
      )}
    </div>
  );
};

export default FormattedAIResponse;
