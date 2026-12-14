// InvoicePdfT2.tsx — Template 2 (Enterprise VWR / Procurement Invoice)
import React, { useState, useEffect } from 'react';
import { getOrgLogoUrl, useOrgLogoUrl } from '../../lib/orgLogo';
import {
    Page,
    Text,
    View,
    Document,
    StyleSheet,
    Link,
    Image,
    pdf,
} from '@react-pdf/renderer';

import type { Invoice } from '../../pages/Invoice';

export type InvoiceTemplateTwoId = 'template2';

export type InvoicePdfT2Item = NonNullable<Invoice['items']>[number] & {
    poLine?: string;
    catalogNo?: string;
};

export type InvoicePdfT2Data = Omit<Invoice, 'items'> & {
    items?: InvoicePdfT2Item[];
    template?: InvoiceTemplateTwoId;

    currencyCode?: string;
    companyLogo?: string;
    website?: string;

    purchaseOrderNumber?: string;
    purchaseOrderDate?: string;
    customerPONumber?: string;
    vendorCode?: string;
    quoteNumber?: string;
    vendorName?: string;

    shipToName?: string;
    shipToAddress?: string;
    shipToAttention?: string;

    freightAmount?: number;
    goodsSubtotal?: number;
    amountDue?: number;

    varianceNote?: string;
    submissionNote?: string;
    revisionNote?: string;
    remittanceNote?: string;
};

export interface InvoicePdfT2Props {
    invoice: Invoice | InvoicePdfT2Data;
    template?: InvoiceTemplateTwoId;
}

const GREEN = '#087443';
const BLUE = '#1682B5';
const YELLOW = '#F5D500';
const DARK = '#263238';
const MUTED = '#667085';
const BORDER = '#D9E0E3';

const formatCurrency = (
    amount: number | undefined | null,
    currency = 'USD'
) =>
    new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency,
        minimumFractionDigits: 2,
    }).format(amount || 0);

const styles = StyleSheet.create({
    page: {
        paddingTop: 28,
        paddingHorizontal: 30,
        paddingBottom: 38,
        fontFamily: 'Helvetica',
        fontSize: 8,
        color: DARK,
        lineHeight: 1.35,
    },
    header: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        marginBottom: 12,
    },
    logoContainer: { width: '48%' },
    logo: { width: 145, height: 55, objectFit: 'contain' },
    companyInfo: {
        width: '48%',
        alignItems: 'flex-end',
        textAlign: 'right',
    },
    invoiceTitle: { fontSize: 23, fontWeight: 'bold', marginBottom: 15 },
    companyName: { fontSize: 11, fontWeight: 'bold', marginBottom: 3 },
    companyDetails: { fontSize: 7.5, color: MUTED, lineHeight: 1.5 },
    link: { color: BLUE, textDecoration: 'none' },

    brandLine: { flexDirection: 'row', height: 3, marginBottom: 12 },
    greenLine: { width: '55%', backgroundColor: GREEN },
    blueLine: { width: '30%', backgroundColor: BLUE },
    yellowLine: { flex: 1, backgroundColor: YELLOW },

    metaContainer: {
        flexDirection: 'row',
        borderWidth: 1,
        borderColor: BORDER,
        marginBottom: 12,
    },
    metaBox: {
        flex: 1,
        padding: 8,
        borderRightWidth: 1,
        borderRightColor: BORDER,
        minHeight: 55,
    },
    metaLast: { borderRightWidth: 0 },
    metaLabel: { fontSize: 7, color: MUTED, fontWeight: 'bold', marginBottom: 6 },
    metaValue: { fontSize: 9, fontWeight: 'bold', color: DARK },
    amountValue: { color: GREEN, fontSize: 11, fontWeight: 'bold' },

    infoContainer: { flexDirection: 'row', gap: 7, marginBottom: 14 },
    infoCard: {
        flex: 1,
        borderWidth: 1,
        borderColor: BORDER,
        borderRadius: 2,
        padding: 8,
        minHeight: 95,
    },
    infoTitle: { fontSize: 8, fontWeight: 'bold', color: BLUE, marginBottom: 6 },
    infoName: { fontSize: 8, fontWeight: 'bold', marginBottom: 3 },
    infoText: { fontSize: 7.5, color: DARK, lineHeight: 1.5 },

    section: { marginBottom: 10 },
    sectionTitle: { fontSize: 9, fontWeight: 'bold', color: GREEN, marginBottom: 5 },
    sectionDivider: { borderBottomWidth: 1, borderBottomColor: BORDER, marginBottom: 7 },

    table: { marginBottom: 8 },
    tableHeader: {
        flexDirection: 'row',
        backgroundColor: GREEN,
        paddingVertical: 7,
        paddingHorizontal: 5,
        alignItems: 'center',
    },
    tableHeaderText: { fontSize: 7, fontWeight: 'bold', color: '#FFFFFF' },
    tableRow: {
        flexDirection: 'row',
        paddingVertical: 6,
        paddingHorizontal: 5,
        borderBottomWidth: 0.5,
        borderBottomColor: BORDER,
        alignItems: 'center',
    },
    alternateRow: { backgroundColor: '#F5F7F7' },
    poLine: { width: '9%' },
    description: { width: '32%', paddingRight: 4 },
    catalog: { width: '16%' },
    quantity: { width: '12%', textAlign: 'right' },
    unitPrice: { width: '15%', textAlign: 'right' },
    amount: { width: '16%', textAlign: 'right' },

    summaryContainer: {
        width: '52%',
        alignSelf: 'flex-end',
        marginTop: 5,
        marginBottom: 8,
    },
    summaryRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        paddingVertical: 3,
    },
    summaryLabel: { fontSize: 8, color: MUTED },
    summaryValue: { fontSize: 8, textAlign: 'right' },
    totalRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        borderTopWidth: 2,
        borderTopColor: GREEN,
        paddingTop: 6,
        marginTop: 3,
    },
    totalLabel: { fontSize: 11, fontWeight: 'bold', color: GREEN },
    totalValue: { fontSize: 12, fontWeight: 'bold', color: GREEN },

    note: {
        backgroundColor: '#EFF5F9',
        borderLeftWidth: 3,
        borderLeftColor: BLUE,
        padding: 8,
        marginTop: 6,
        marginBottom: 12,
    },
    noteTitle: { fontSize: 8, fontWeight: 'bold', marginBottom: 3 },
    noteText: { fontSize: 7.5, lineHeight: 1.5, color: DARK },

    termsSection: {
        marginTop: 5,
        borderTopWidth: 1,
        borderTopColor: BORDER,
        paddingTop: 8,
    },
    termsGrid: { flexDirection: 'row', gap: 15 },
    termsColumn: { flex: 1 },
    termTitle: { fontSize: 8, fontWeight: 'bold', marginTop: 5, marginBottom: 3 },
    termText: { fontSize: 7.5, color: DARK, lineHeight: 1.5 },

    footer: {
        position: 'absolute',
        bottom: 16,
        left: 30,
        right: 30,
        borderTopWidth: 1,
        borderTopColor: BORDER,
        paddingTop: 5,
        flexDirection: 'row',
        justifyContent: 'space-between',
    },
    footerText: { fontSize: 6.5, color: MUTED },
});

export const InvoicePdfT2 = ({ invoice }: InvoicePdfT2Props) => {
    const data = invoice as InvoicePdfT2Data;

    const companyName = invoice.companyName || invoice.practiceName || '';
    const companyAddress = invoice.companyAddress || invoice.practiceAddress || '';
    const companyEmail = invoice.companyEmail || invoice.practiceEmail || '';
    const companyPhone = invoice.companyPhone || invoice.practicePhone || '';
    const clientName = invoice.clientName || invoice.patientName || '';
    const clientAddress = invoice.clientAddress || invoice.patientAddress || '';
    const currency = data.currencyCode || 'USD';
    const items = data.items || [];
    const freight = Number(data.freightAmount || 0);
    const goodsSubtotal = data.goodsSubtotal ?? invoice.subtotal - freight;
    const totalAmount = data.amountDue ?? invoice.total;
    const amountDue = invoice.balanceDue ?? totalAmount;
    const purchaseOrderNumber = data.purchaseOrderNumber || '';

    return (
        <Document>
            <Page size="A4" style={styles.page} wrap>
                {/* HEADER */}
                <View style={styles.header}>
                    <View style={styles.logoContainer}>
                        {(data.companyLogo || getOrgLogoUrl()) ? (
                            <Image src={(data.companyLogo || getOrgLogoUrl())!} style={styles.logo} />
                        ) : (
                            <Text style={[styles.companyName, { color: GREEN }]}>
                                {companyName}
                            </Text>
                        )}
                    </View>

                    <View style={styles.companyInfo}>
                        <Text style={styles.invoiceTitle}>INVOICE</Text>
                        <Text style={styles.companyName}>{companyName}</Text>
                        {companyAddress ? (
                            <Text style={styles.companyDetails}>{companyAddress}</Text>
                        ) : null}
                        <Text style={styles.companyDetails}>
                            {[companyPhone, companyEmail].filter(Boolean).join(' · ')}
                        </Text>
                        {data.website ? (
                            <Link src={data.website} style={styles.link}>
                                {data.website}
                            </Link>
                        ) : null}
                    </View>
                </View>

                {/* BRAND DIVIDER */}
                <View style={styles.brandLine}>
                    <View style={styles.greenLine} />
                    <View style={styles.blueLine} />
                    <View style={styles.yellowLine} />
                </View>

                {/* INVOICE META */}
                <View style={styles.metaContainer}>
                    <View style={styles.metaBox}>
                        <Text style={styles.metaLabel}>INVOICE NO.</Text>
                        <Text style={styles.metaValue}>{invoice.invoiceNumber}</Text>
                    </View>
                    <View style={styles.metaBox}>
                        <Text style={styles.metaLabel}>VWR PURCHASE ORDER</Text>
                        <Text style={[styles.metaValue, { color: GREEN }]}>
                            {purchaseOrderNumber || '—'}
                        </Text>
                    </View>
                    <View style={styles.metaBox}>
                        <Text style={styles.metaLabel}>ISSUE DATE</Text>
                        <Text style={styles.metaValue}>{invoice.issueDate || '—'}</Text>
                    </View>
                    <View style={styles.metaBox}>
                        <Text style={styles.metaLabel}>DUE DATE</Text>
                        <Text style={styles.metaValue}>{invoice.dueDate || '—'}</Text>
                    </View>
                    <View style={[styles.metaBox, styles.metaLast]}>
                        <Text style={styles.metaLabel}>AMOUNT DUE</Text>
                        <Text style={styles.amountValue}>
                            {formatCurrency(amountDue, currency)}
                        </Text>
                    </View>
                </View>

                {/* BILL TO / SHIP TO / REFERENCES */}
                <View style={styles.infoContainer}>
                    <View style={styles.infoCard}>
                        <Text style={styles.infoTitle}>BILL TO</Text>
                        <Text style={styles.infoName}>{clientName}</Text>
                        <Text style={styles.infoText}>{clientAddress}</Text>
                        {invoice.clientEmail || invoice.patientEmail ? (
                            <Text style={styles.infoText}>
                                {invoice.clientEmail || invoice.patientEmail}
                            </Text>
                        ) : null}
                        {invoice.clientPhone || invoice.patientPhone ? (
                            <Text style={styles.infoText}>
                                {invoice.clientPhone || invoice.patientPhone}
                            </Text>
                        ) : null}
                    </View>

                    <View style={styles.infoCard}>
                        <Text style={styles.infoTitle}>SHIP TO (END CUSTOMER)</Text>
                        <Text style={styles.infoName}>{data.shipToName || '—'}</Text>
                        <Text style={styles.infoText}>{data.shipToAddress || ''}</Text>
                        {data.shipToAttention ? (
                            <Text style={styles.infoText}>Attn: {data.shipToAttention}</Text>
                        ) : null}
                    </View>

                    <View style={styles.infoCard}>
                        <Text style={styles.infoTitle}>REFERENCES</Text>
                        <Text style={styles.infoText}>
                            VWR PO: {purchaseOrderNumber || '—'}
                        </Text>
                        <Text style={styles.infoText}>
                            Customer PO: {data.customerPONumber || '—'}
                        </Text>
                        <Text style={styles.infoText}>
                            Vendor code: {data.vendorCode || '—'}
                        </Text>
                        <Text style={styles.infoText}>
                            Quote: {data.quoteNumber || '—'}
                        </Text>
                        {data.vendorName ? (
                            <Text style={styles.infoText}>Vendor: {data.vendorName}</Text>
                        ) : null}
                    </View>
                </View>

                {/* ITEMS SUPPLIED */}
                <View style={styles.section}>
                    <Text style={styles.sectionTitle}>ITEMS SUPPLIED</Text>
                    <View style={styles.sectionDivider} />

                    <View style={styles.table}>
                        <View style={styles.tableHeader}>
                            <Text style={[styles.tableHeaderText, styles.poLine]}>PO LINE</Text>
                            <Text style={[styles.tableHeaderText, styles.description]}>
                                DESCRIPTION
                            </Text>
                            <Text style={[styles.tableHeaderText, styles.catalog]}>
                                CATALOG NO.
                            </Text>
                            <Text style={[styles.tableHeaderText, styles.quantity]}>QTY</Text>
                            <Text style={[styles.tableHeaderText, styles.unitPrice]}>
                                UNIT PRICE
                            </Text>
                            <Text style={[styles.tableHeaderText, styles.amount]}>AMOUNT</Text>
                        </View>

                        {items.map((item, index) => (
                            <View
                                key={item.id || index}
                                style={[
                                    styles.tableRow,
                                    ...(index % 2 === 1 ? [styles.alternateRow] : []),
                                ]}
                            >
                                <Text style={styles.poLine}>{item.poLine || '—'}</Text>
                                <Text style={styles.description}>{item.description}</Text>
                                <Text style={styles.catalog}>
                                    {item.catalogNo || item.code || '—'}
                                </Text>
                                <Text style={styles.quantity}>{item.quantity}</Text>
                                <Text style={styles.unitPrice}>
                                    {formatCurrency(item.rate, currency)}
                                </Text>
                                <Text style={styles.amount}>
                                    {formatCurrency(item.total, currency)}
                                </Text>
                            </View>
                        ))}

                        {freight > 0 ? (
                            <View style={styles.tableRow}>
                                <Text style={styles.poLine}>—</Text>
                                <View style={styles.description}>
                                    <Text>Prepaid freight</Text>
                                    {data.submissionNote ? (
                                        <Text style={styles.termText}>{data.submissionNote}</Text>
                                    ) : null}
                                </View>
                                <Text style={styles.catalog}>—</Text>
                                <Text style={styles.quantity}>1</Text>
                                <Text style={styles.unitPrice}>
                                    {formatCurrency(freight, currency)}
                                </Text>
                                <Text style={styles.amount}>
                                    {formatCurrency(freight, currency)}
                                </Text>
                            </View>
                        ) : null}
                    </View>
                </View>

                {/* TOTALS */}
                <View style={styles.summaryContainer}>
                    <View style={styles.summaryRow}>
                        <Text style={styles.summaryLabel}>Goods</Text>
                        <Text style={styles.summaryValue}>
                            {formatCurrency(goodsSubtotal, currency)}
                        </Text>
                    </View>
                    {freight > 0 ? (
                        <View style={styles.summaryRow}>
                            <Text style={styles.summaryLabel}>Prepaid freight</Text>
                            <Text style={styles.summaryValue}>
                                {formatCurrency(freight, currency)}
                            </Text>
                        </View>
                    ) : null}
                    <View style={styles.summaryRow}>
                        <Text style={styles.summaryLabel}>Tax</Text>
                        <Text style={styles.summaryValue}>
                            {invoice.taxAmount > 0
                                ? formatCurrency(invoice.taxAmount, currency)
                                : '—'}
                        </Text>
                    </View>
                    <View style={styles.totalRow}>
                        <Text style={styles.totalLabel}>Amount due ({currency})</Text>
                        <Text style={styles.totalValue}>
                            {formatCurrency(totalAmount, currency)}
                        </Text>
                    </View>
                    {invoice.amountPaid > 0 ? (
                        <>
                            <View style={styles.summaryRow}>
                                <Text style={styles.summaryLabel}>Amount paid</Text>
                                <Text style={styles.summaryValue}>
                                    {formatCurrency(invoice.amountPaid, currency)}
                                </Text>
                            </View>
                            <View style={styles.summaryRow}>
                                <Text style={styles.summaryLabel}>Balance due</Text>
                                <Text style={styles.summaryValue}>
                                    {formatCurrency(amountDue, currency)}
                                </Text>
                            </View>
                        </>
                    ) : null}
                </View>

                {/* VARIANCE / CUSTOM NOTE */}
                {invoice.notes || data.varianceNote ? (
                    <View style={styles.note}>
                        <Text style={styles.noteTitle}>
                            {data.varianceNote ? 'NOTE' : 'NOTES'}
                        </Text>
                        <Text style={styles.noteText}>
                            {data.varianceNote || invoice.notes}
                        </Text>
                    </View>
                ) : null}

                {/* PAYMENT AND REVISION TERMS */}
                <View style={styles.termsSection}>
                    <Text style={styles.sectionTitle}>INVOICE AND PAYMENT TERMS</Text>
                    <View style={styles.sectionDivider} />

                    <View style={styles.termsGrid}>
                        <View style={styles.termsColumn}>
                            <Text style={styles.termTitle}>Submission</Text>
                            <Text style={styles.termText}>
                                {data.submissionNote ||
                                    'Invoice submitted according to the customer purchase order instructions.'}
                            </Text>
                            <Text style={styles.termTitle}>Payment terms</Text>
                            <Text style={styles.termText}>
                                {invoice.paymentTerms || 'Payment due according to invoice terms.'}
                            </Text>
                        </View>
                        <View style={styles.termsColumn}>
                            <Text style={styles.termTitle}>Revision</Text>
                            <Text style={styles.termText}>
                                {data.revisionNote ||
                                    'This invoice reflects the latest issued revision.'}
                            </Text>
                            <Text style={styles.termTitle}>Remittance</Text>
                            <Text style={styles.termText}>
                                {data.remittanceNote ||
                                    `For payment details, contact ${companyEmail || 'the billing department'}.`}
                            </Text>
                        </View>
                    </View>
                </View>

                {/* FOOTER */}
                <View style={styles.footer} fixed>
                    <Text style={styles.footerText}>
                        {companyName} · {companyAddress} · {companyEmail}
                    </Text>
                    <Text style={styles.footerText}>
                        {invoice.invoiceNumber}
                        {purchaseOrderNumber ? ` · PO ${purchaseOrderNumber}` : ''}
                    </Text>
                </View>
            </Page>
        </Document>
    );
};

/* ─────────────────────────── HTML PREVIEW (Template 2) ─────────────────────────── */

export const InvoiceTemplateTwoPreview: React.FC<{
    invoice: Invoice | InvoicePdfT2Data;
}> = ({ invoice }) => {
    const data = invoice as InvoicePdfT2Data;
    const companyName = invoice.companyName || invoice.practiceName || '';
    const companyAddress = invoice.companyAddress || invoice.practiceAddress || '';
    const companyEmail = invoice.companyEmail || invoice.practiceEmail || '';
    const companyPhone = invoice.companyPhone || invoice.practicePhone || '';
    const clientName = invoice.clientName || invoice.patientName || '';
    const clientAddress = invoice.clientAddress || invoice.patientAddress || '';
    const currency = data.currencyCode || 'USD';
    const items = (data.items || []).map((item) => ({
        ...item,
        poLine: item.poLine || '—',
        catalogNo: item.catalogNo || item.code || '—',
    }));
    const freight = Number(data.freightAmount ?? 0);
    const goodsSubtotal = data.goodsSubtotal ?? invoice.subtotal;
    const totalAmount = data.amountDue ?? invoice.total;
    const amountDue = invoice.balanceDue ?? totalAmount;
    const purchaseOrderNumber = data.purchaseOrderNumber || '';
    const orgLogoUrl = useOrgLogoUrl();
    const logoUrl = data.companyLogo || orgLogoUrl;

    return (
        <div
            id="printable-invoice-template-two"
            className="bg-white p-8 sm:p-10 rounded-2xl border border-slate-200 shadow-md max-w-4xl mx-auto text-[#263238] print:border-none print:shadow-none print:p-0 print:m-0 print:max-w-none print:w-full print:rounded-none"
        >
            {/* HEADER */}
            <div className="flex flex-col sm:flex-row justify-between items-start gap-4 mb-4">
                <div className="w-full sm:w-1/2">
                    {logoUrl && (
                        <img
                            src={logoUrl}
                            alt={companyName || 'Business Logo'}
                            className="h-12 w-auto max-w-[180px] object-contain mb-2"
                        />
                    )}
                    <p className="text-sm font-bold text-[#087443]">{companyName}</p>
                </div>

                <div className="w-full sm:w-1/2 sm:text-right">
                    <h1 className="text-3xl font-black tracking-tight text-[#263238] mb-2">
                        INVOICE
                    </h1>
                    {data.revisionNote && (
                        <div className="inline-block bg-[#F5D500] px-2.5 py-1 text-[10px] font-bold text-slate-900 mb-2">
                            {data.revisionNote}
                        </div>
                    )}
                    <p className="text-xs font-bold text-[#263238]">{companyName}</p>
                    {companyAddress && (
                        <p className="text-[11px] text-[#667085] whitespace-pre-line">
                            {companyAddress}
                        </p>
                    )}
                    <p className="text-[11px] text-[#667085]">
                        {[companyPhone, companyEmail].filter(Boolean).join(' · ')}
                    </p>
                    {data.website && (
                        <a
                            href={data.website}
                            target="_blank"
                            rel="noreferrer"
                            className="text-[11px] text-[#1682B5] hover:underline"
                        >
                            {data.website}
                        </a>
                    )}
                </div>
            </div>

            {/* 3-COLOR BRAND DIVIDER */}
            <div className="flex h-1 w-full mb-4 overflow-hidden rounded-xs">
                <div className="w-[55%] bg-[#087443]" />
                <div className="w-[30%] bg-[#1682B5]" />
                <div className="flex-1 bg-[#F5D500]" />
            </div>

            {/* 5-BOX INVOICE METADATA STRIP */}
            <div className="grid grid-cols-2 sm:grid-cols-5 border border-[#D9E0E3] mb-4 divide-y sm:divide-y-0 sm:divide-x divide-[#D9E0E3]">
                <div className="p-2.5">
                    <p className="text-[10px] font-bold text-[#667085] uppercase mb-1">
                        INVOICE NO.
                    </p>
                    <p className="text-xs font-bold text-[#263238] font-mono">
                        {invoice.invoiceNumber}
                    </p>
                </div>
                <div className="p-2.5">
                    <p className="text-[10px] font-bold text-[#667085] uppercase mb-1">
                        VWR PURCHASE ORDER
                    </p>
                    <p className="text-xs font-bold text-[#087443] font-mono">
                        {purchaseOrderNumber || '—'}
                    </p>
                </div>
                <div className="p-2.5">
                    <p className="text-[10px] font-bold text-[#667085] uppercase mb-1">
                        ISSUE DATE
                    </p>
                    <p className="text-xs font-bold text-[#263238]">
                        {invoice.issueDate || '—'}
                    </p>
                </div>
                <div className="p-2.5">
                    <p className="text-[10px] font-bold text-[#667085] uppercase mb-1">
                        DUE DATE
                    </p>
                    <p className="text-xs font-bold text-[#263238]">
                        {invoice.dueDate || '—'}
                    </p>
                </div>
                <div className="p-2.5 col-span-2 sm:col-span-1">
                    <p className="text-[10px] font-bold text-[#667085] uppercase mb-1">
                        AMOUNT DUE
                    </p>
                    <p className="text-sm font-extrabold text-[#087443]">
                        {formatCurrency(amountDue, currency)}
                    </p>
                </div>
            </div>

            {/* BILL TO / SHIP TO / REFERENCES */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-5 text-xs">
                <div className="border border-[#D9E0E3] rounded-xs p-3">
                    <p className="text-[11px] font-bold text-[#1682B5] uppercase mb-1.5">
                        BILL TO
                    </p>
                    <p className="font-bold text-[#263238] mb-0.5">{clientName}</p>
                    {clientAddress && (
                        <p className="text-[11px] text-[#263238] whitespace-pre-line">
                            {clientAddress}
                        </p>
                    )}
                    {(invoice.clientEmail || invoice.patientEmail) && (
                        <p className="text-[11px] text-[#667085] mt-0.5">
                            {invoice.clientEmail || invoice.patientEmail}
                        </p>
                    )}
                    {(invoice.clientPhone || invoice.patientPhone) && (
                        <p className="text-[11px] text-[#667085]">
                            {invoice.clientPhone || invoice.patientPhone}
                        </p>
                    )}
                </div>

                <div className="border border-[#D9E0E3] rounded-xs p-3">
                    <p className="text-[11px] font-bold text-[#1682B5] uppercase mb-1.5">
                        SHIP TO (END CUSTOMER)
                    </p>
                    <p className="font-bold text-[#263238] mb-0.5">
                        {data.shipToName || clientName}
                    </p>
                    <p className="text-[11px] text-[#263238] whitespace-pre-line">
                        {data.shipToAddress || clientAddress || '—'}
                    </p>
                    {data.shipToAttention && (
                        <p className="text-[11px] text-[#667085] mt-1">
                            Attn: {data.shipToAttention}
                        </p>
                    )}
                </div>

                <div className="border border-[#D9E0E3] rounded-xs p-3 space-y-0.5 text-[11px]">
                    <p className="text-[11px] font-bold text-[#1682B5] uppercase mb-1.5">
                        REFERENCES
                    </p>
                    <p>
                        <span className="text-[#667085]">VWR PO:</span>{' '}
                        <strong>{purchaseOrderNumber || '—'}</strong>
                    </p>
                    <p>
                        <span className="text-[#667085]">Customer PO:</span>{' '}
                        {data.customerPONumber || '—'}
                    </p>
                    <p>
                        <span className="text-[#667085]">Vendor code:</span>{' '}
                        {data.vendorCode || '—'}
                    </p>
                    <p>
                        <span className="text-[#667085]">Quote:</span>{' '}
                        {data.quoteNumber || '—'}
                    </p>
                    {data.vendorName && (
                        <p>
                            <span className="text-[#667085]">Vendor:</span> {data.vendorName}
                        </p>
                    )}
                </div>
            </div>

            {/* ITEMS SUPPLIED TABLE */}
            <div className="mb-4">
                <h3 className="text-xs font-bold text-[#087443] uppercase tracking-wider mb-1.5">
                    ITEMS SUPPLIED
                </h3>
                <div className="border-b border-[#D9E0E3] mb-2" />

                <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                        <thead>
                            <tr className="bg-[#087443] text-white text-[10px] font-bold uppercase">
                                <th className="py-2 px-2.5 w-20">PO LINE</th>
                                <th className="py-2 px-2.5">DESCRIPTION</th>
                                <th className="py-2 px-2.5 w-28">CATALOG NO.</th>
                                <th className="py-2 px-2.5 w-16 text-right">QTY</th>
                                <th className="py-2 px-2.5 w-28 text-right">UNIT PRICE</th>
                                <th className="py-2 px-2.5 w-28 text-right">AMOUNT</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-[#D9E0E3]">
                            {items.map((item, index) => (
                                <tr
                                    key={item.id || index}
                                    className={index % 2 === 1 ? 'bg-[#F5F7F7]' : 'bg-white'}
                                >
                                    <td className="py-2 px-2.5 font-mono text-[11px]">
                                        {item.poLine}
                                    </td>
                                    <td className="py-2 px-2.5 font-medium text-[#263238]">
                                        {item.description}
                                    </td>
                                    <td className="py-2 px-2.5 font-mono text-[11px]">
                                        {item.catalogNo}
                                    </td>
                                    <td className="py-2 px-2.5 text-right">{item.quantity}</td>
                                    <td className="py-2 px-2.5 text-right">
                                        {formatCurrency(item.rate, currency)}
                                    </td>
                                    <td className="py-2 px-2.5 text-right font-semibold">
                                        {formatCurrency(item.total, currency)}
                                    </td>
                                </tr>
                            ))}
                            {freight > 0 && (
                                <tr className="bg-white">
                                    <td className="py-2 px-2.5 font-mono text-[11px]">—</td>
                                    <td className="py-2 px-2.5">
                                        <p className="font-medium">Prepaid freight</p>
                                        {data.submissionNote && (
                                            <p className="text-[10px] text-[#667085]">
                                                {data.submissionNote}
                                            </p>
                                        )}
                                    </td>
                                    <td className="py-2 px-2.5">—</td>
                                    <td className="py-2 px-2.5 text-right">1</td>
                                    <td className="py-2 px-2.5 text-right">
                                        {formatCurrency(freight, currency)}
                                    </td>
                                    <td className="py-2 px-2.5 text-right font-semibold">
                                        {formatCurrency(freight, currency)}
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* TOTALS SUMMARY */}
            <div className="flex justify-end mb-4">
                <div className="w-full sm:w-1/2 space-y-1.5 text-xs">
                    <div className="flex justify-between">
                        <span className="text-[#667085]">Goods</span>
                        <span>{formatCurrency(goodsSubtotal, currency)}</span>
                    </div>
                    {freight > 0 && (
                        <div className="flex justify-between">
                            <span className="text-[#667085]">Prepaid freight</span>
                            <span>{formatCurrency(freight, currency)}</span>
                        </div>
                    )}
                    {invoice.discountAmount > 0 && (
                        <div className="flex justify-between text-emerald-700">
                            <span>Discount ({invoice.discountPercentage}%)</span>
                            <span>-{formatCurrency(invoice.discountAmount, currency)}</span>
                        </div>
                    )}
                    <div className="flex justify-between">
                        <span className="text-[#667085]">Tax</span>
                        <span>
                            {invoice.taxAmount > 0
                                ? formatCurrency(invoice.taxAmount, currency)
                                : '—'}
                        </span>
                    </div>
                    <div className="flex justify-between border-t-2 border-[#087443] pt-2 text-sm font-bold text-[#087443]">
                        <span>Amount due ({currency})</span>
                        <span>{formatCurrency(totalAmount, currency)}</span>
                    </div>
                    {invoice.amountPaid > 0 && (
                        <>
                            <div className="flex justify-between text-[#667085]">
                                <span>Amount paid</span>
                                <span>{formatCurrency(invoice.amountPaid, currency)}</span>
                            </div>
                            <div className="flex justify-between font-bold text-[#263238]">
                                <span>Balance due</span>
                                <span>{formatCurrency(amountDue, currency)}</span>
                            </div>
                        </>
                    )}
                </div>
            </div>

            {/* VARIANCE / CUSTOM NOTE */}
            {(data.varianceNote || invoice.notes) && (
                <div className="bg-[#EFF5F9] border-l-4 border-[#1682B5] p-3 mb-4 text-xs">
                    <p className="font-bold text-[#263238] mb-1">
                        {data.varianceNote ? 'NOTE' : 'NOTES'}
                    </p>
                    <p className="text-[11px] text-[#263238] leading-relaxed">
                        {data.varianceNote || invoice.notes}
                    </p>
                </div>
            )}

            {/* INVOICE AND PAYMENT TERMS */}
            <div className="border-t border-[#D9E0E3] pt-3 mb-6">
                <h3 className="text-xs font-bold text-[#087443] uppercase tracking-wider mb-1.5">
                    INVOICE AND PAYMENT TERMS
                </h3>
                <div className="border-b border-[#D9E0E3] mb-3" />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 text-[11px]">
                    <div className="space-y-2">
                        <div>
                            <p className="font-bold text-[#263238]">Submission</p>
                            <p className="text-[#667085]">
                                {data.submissionNote ||
                                    'Invoice submitted according to the customer purchase order instructions.'}
                            </p>
                        </div>
                        <div>
                            <p className="font-bold text-[#263238]">Payment terms</p>
                            <p className="text-[#667085]">
                                {invoice.paymentTerms ||
                                    'Payment due according to invoice terms.'}
                            </p>
                        </div>
                    </div>
                    <div className="space-y-2">
                        <div>
                            <p className="font-bold text-[#263238]">Revision</p>
                            <p className="text-[#667085]">
                                {data.revisionNote ||
                                    'This invoice reflects the latest issued revision.'}
                            </p>
                        </div>
                        <div>
                            <p className="font-bold text-[#263238]">Remittance</p>
                            <p className="text-[#667085]">
                                {data.remittanceNote ||
                                    `For payment details, contact ${companyEmail || 'the billing department'}.`}
                            </p>
                        </div>
                    </div>
                </div>
            </div>

            {/* FOOTER */}
            <div className="border-t border-[#D9E0E3] pt-3 flex flex-col sm:flex-row justify-between text-[10px] text-[#667085]">
                <span>
                    {companyName} · {companyAddress} · {companyEmail}
                </span>
                <span>
                    {invoice.invoiceNumber}
                    {purchaseOrderNumber ? ` · PO ${purchaseOrderNumber}` : ''}
                </span>
            </div>
        </div>
    );
};

/* ─────────────────────────── LIVE PDF VIEWER (Template 2) ─────────────────────────── */

export const InvoicePdfT2LiveViewer: React.FC<{
    invoice: InvoicePdfT2Data;
}> = ({ invoice }) => {
    const [blobUrl, setBlobUrl] = useState<string | null>(null);
    const [loading, setLoading] = useState<boolean>(true);

    useEffect(() => {
        let active = true;
        let currentUrl: string | null = null;
        setLoading(true);

        pdf(<InvoicePdfT2 invoice={invoice} template="template2" />)
            .toBlob()
            .then((blob) => {
                if (!active) return;
                currentUrl = URL.createObjectURL(blob);
                setBlobUrl(currentUrl);
                setLoading(false);
            })
            .catch((err) => {
                console.error('Error rendering T2 PDF preview:', err);
                if (active) setLoading(false);
            });

        return () => {
            active = false;
            if (currentUrl) URL.revokeObjectURL(currentUrl);
        };
    }, [invoice]);

    if (loading) {
        return (
            <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center text-xs text-slate-500 max-w-4xl mx-auto">
                Generating live PDF preview (Template 2: Enterprise VWR)...
            </div>
        );
    }

    if (!blobUrl) {
        return (
            <div className="bg-white rounded-2xl border border-rose-200 p-8 text-center text-xs text-rose-600 max-w-4xl mx-auto">
                Unable to render live PDF. Use the HTML preview instead.
            </div>
        );
    }

    return (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-md overflow-hidden max-w-4xl mx-auto">
            <iframe
                src={blobUrl}
                title="Invoice PDF T2 Preview"
                className="w-full h-[820px] border-0"
            />
        </div>
    );
};

export default InvoicePdfT2;
