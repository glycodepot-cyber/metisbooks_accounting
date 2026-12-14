// InvoicePdfT3.tsx — Template 3 (Modern Executive Procurement Invoice, referencing InvoicePdfT2 data)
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

export type InvoiceTemplateThreeId = 'template3';

export type InvoicePdfT3Item = NonNullable<Invoice['items']>[number] & {
    poLine?: string;
    catalogNo?: string;
};

export type InvoicePdfT3Data = Omit<Invoice, 'items'> & {
    items?: InvoicePdfT3Item[];
    template?: InvoiceTemplateThreeId;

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

export interface InvoicePdfT3Props {
    invoice: Invoice | InvoicePdfT3Data;
    template?: InvoiceTemplateThreeId;
}

const NAVY = '#1E293B';
const ACCENT = '#2563EB';
const TEAL = '#0D9488';
const DARK = '#0F172A';
const MUTED = '#64748B';
const BORDER = '#CBD5E1';
const LIGHT_BG = '#F8FAFC';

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
    headerBanner: {
        backgroundColor: NAVY,
        color: '#FFFFFF',
        paddingVertical: 14,
        paddingHorizontal: 16,
        borderRadius: 4,
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        marginBottom: 12,
    },
    logoContainer: { width: '50%' },
    logo: { width: 140, height: 50, objectFit: 'contain' },
    companyInfo: {
        width: '48%',
        alignItems: 'flex-end',
        textAlign: 'right',
    },
    invoiceTitle: {
        fontSize: 22,
        fontWeight: 'bold',
        color: '#FFFFFF',
        letterSpacing: 1,
        marginBottom: 4,
    },
    companyNameLight: {
        fontSize: 12,
        fontWeight: 'bold',
        color: '#FFFFFF',
        marginBottom: 3,
    },
    companyDetailsLight: {
        fontSize: 7.5,
        color: '#CBD5E1',
        lineHeight: 1.45,
    },
    linkLight: { color: '#38BDF8', textDecoration: 'none', fontSize: 7.5 },

    metaContainer: {
        flexDirection: 'row',
        backgroundColor: LIGHT_BG,
        borderWidth: 1,
        borderColor: BORDER,
        borderRadius: 3,
        marginBottom: 12,
    },
    metaBox: {
        flex: 1,
        padding: 8,
        borderRightWidth: 1,
        borderRightColor: BORDER,
        minHeight: 50,
    },
    metaLast: { borderRightWidth: 0 },
    metaLabel: { fontSize: 6.5, color: MUTED, fontWeight: 'bold', marginBottom: 5 },
    metaValue: { fontSize: 9, fontWeight: 'bold', color: DARK },
    amountValue: { color: ACCENT, fontSize: 11, fontWeight: 'bold' },

    infoContainer: { flexDirection: 'row', gap: 8, marginBottom: 14 },
    infoCard: {
        flex: 1,
        borderWidth: 1,
        borderColor: BORDER,
        borderTopWidth: 2.5,
        borderTopColor: ACCENT,
        borderRadius: 3,
        padding: 8,
        minHeight: 92,
    },
    infoTitle: { fontSize: 7.5, fontWeight: 'bold', color: ACCENT, marginBottom: 5 },
    infoName: { fontSize: 8.5, fontWeight: 'bold', marginBottom: 3, color: DARK },
    infoText: { fontSize: 7.5, color: DARK, lineHeight: 1.45 },

    section: { marginBottom: 10 },
    sectionTitle: { fontSize: 9, fontWeight: 'bold', color: NAVY, marginBottom: 5 },
    sectionDivider: { borderBottomWidth: 1, borderBottomColor: BORDER, marginBottom: 7 },

    table: { marginBottom: 8 },
    tableHeader: {
        flexDirection: 'row',
        backgroundColor: NAVY,
        paddingVertical: 7,
        paddingHorizontal: 6,
        alignItems: 'center',
    },
    tableHeaderText: { fontSize: 7, fontWeight: 'bold', color: '#FFFFFF' },
    tableRow: {
        flexDirection: 'row',
        paddingVertical: 6,
        paddingHorizontal: 6,
        borderBottomWidth: 0.5,
        borderBottomColor: BORDER,
        alignItems: 'center',
    },
    alternateRow: { backgroundColor: LIGHT_BG },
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
        backgroundColor: LIGHT_BG,
        padding: 8,
        borderRadius: 3,
        borderWidth: 1,
        borderColor: BORDER,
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
        borderTopWidth: 1.5,
        borderTopColor: NAVY,
        paddingTop: 6,
        marginTop: 3,
    },
    totalLabel: { fontSize: 10.5, fontWeight: 'bold', color: NAVY },
    totalValue: { fontSize: 11.5, fontWeight: 'bold', color: ACCENT },

    note: {
        backgroundColor: '#EFF6FF',
        borderLeftWidth: 3,
        borderLeftColor: ACCENT,
        padding: 8,
        marginTop: 6,
        marginBottom: 12,
    },
    noteTitle: { fontSize: 8, fontWeight: 'bold', marginBottom: 3, color: NAVY },
    noteText: { fontSize: 7.5, lineHeight: 1.5, color: DARK },

    termsSection: {
        marginTop: 5,
        borderTopWidth: 1,
        borderTopColor: BORDER,
        paddingTop: 8,
    },
    termsGrid: { flexDirection: 'row', gap: 15 },
    termsColumn: { flex: 1 },
    termTitle: { fontSize: 8, fontWeight: 'bold', marginTop: 5, marginBottom: 3, color: NAVY },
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

export const InvoicePdfT3 = ({ invoice }: InvoicePdfT3Props) => {
    const data = invoice as InvoicePdfT3Data;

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
                {/* HEADER BANNER */}
                <View style={styles.headerBanner}>
                    <View style={styles.logoContainer}>
                        {(data.companyLogo || getOrgLogoUrl()) ? (
                            <Image src={(data.companyLogo || getOrgLogoUrl())!} style={styles.logo} />
                        ) : (
                            <Text style={styles.companyNameLight}>{companyName}</Text>
                        )}
                        {companyAddress ? (
                            <Text style={styles.companyDetailsLight}>{companyAddress}</Text>
                        ) : null}
                        <Text style={styles.companyDetailsLight}>
                            {[companyPhone, companyEmail].filter(Boolean).join(' · ')}
                        </Text>
                        {data.website ? (
                            <Link src={data.website} style={styles.linkLight}>
                                {data.website}
                            </Link>
                        ) : null}
                    </View>

                    <View style={styles.companyInfo}>
                        <Text style={styles.invoiceTitle}>INVOICE</Text>
                        <Text style={styles.companyDetailsLight}>
                            No: {invoice.invoiceNumber}
                        </Text>
                        <Text style={[styles.companyDetailsLight, { color: TEAL, fontWeight: 'bold', marginTop: 2 }]}>
                            Status: {(invoice.status || 'draft').toUpperCase()}
                        </Text>
                    </View>
                </View>

                {/* INVOICE META */}
                <View style={styles.metaContainer}>
                    <View style={styles.metaBox}>
                        <Text style={styles.metaLabel}>INVOICE NO.</Text>
                        <Text style={styles.metaValue}>{invoice.invoiceNumber}</Text>
                    </View>
                    <View style={styles.metaBox}>
                        <Text style={styles.metaLabel}>PURCHASE ORDER</Text>
                        <Text style={[styles.metaValue, { color: ACCENT }]}>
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
                        <Text style={styles.infoName}>{data.shipToName || clientName}</Text>
                        <Text style={styles.infoText}>
                            {data.shipToAddress || clientAddress || '—'}
                        </Text>
                        {data.shipToAttention ? (
                            <Text style={styles.infoText}>Attn: {data.shipToAttention}</Text>
                        ) : null}
                    </View>

                    <View style={styles.infoCard}>
                        <Text style={styles.infoTitle}>REFERENCES</Text>
                        <Text style={styles.infoText}>
                            PO Number: {purchaseOrderNumber || '—'}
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
                                <Text style={styles.poLine}>{item.poLine || `0000${index + 1}`}</Text>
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
                    {invoice.discountAmount > 0 ? (
                        <View style={styles.summaryRow}>
                            <Text style={styles.summaryLabel}>
                                Discount ({invoice.discountPercentage}%)
                            </Text>
                            <Text style={styles.summaryValue}>
                                -{formatCurrency(invoice.discountAmount, currency)}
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

/* ─────────────────────────── HTML PREVIEW (Template 3) ─────────────────────────── */

export const InvoiceTemplateThreePreview: React.FC<{
    invoice: Invoice | InvoicePdfT3Data;
}> = ({ invoice }) => {
    const data = invoice as InvoicePdfT3Data;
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
            id="printable-invoice-template-three"
            className="bg-white p-8 sm:p-10 rounded-2xl border border-slate-200 shadow-md max-w-4xl mx-auto text-slate-900 print:border-none print:shadow-none print:p-0 print:m-0 print:max-w-none print:w-full print:rounded-none"
        >
            {/* EXECUTIVE NAVY HEADER BANNER */}
            <div className="bg-slate-900 text-white p-6 rounded-xl flex flex-col sm:flex-row justify-between items-start gap-4 mb-5">
                <div className="w-full sm:w-1/2 space-y-1">
                    {logoUrl && (
                        <div className="inline-block bg-white/95 px-2.5 py-1.5 rounded-lg mb-1">
                            <img
                                src={logoUrl}
                                alt={companyName || 'Business Logo'}
                                className="h-8 w-auto max-w-[160px] object-contain"
                            />
                        </div>
                    )}
                    <p className="text-sm font-bold text-white">{companyName}</p>
                    {companyAddress && (
                        <p className="text-[11px] text-slate-300 whitespace-pre-line">
                            {companyAddress}
                        </p>
                    )}
                    <p className="text-[11px] text-slate-300">
                        {[companyPhone, companyEmail].filter(Boolean).join(' · ')}
                    </p>
                    {data.website && (
                        <a
                            href={data.website}
                            target="_blank"
                            rel="noreferrer"
                            className="text-[11px] text-sky-400 hover:underline block"
                        >
                            {data.website}
                        </a>
                    )}
                </div>

                <div className="w-full sm:w-1/2 sm:text-right">
                    <h1 className="text-3xl font-black tracking-wider text-white mb-1">
                        INVOICE
                    </h1>
                    <p className="text-xs font-mono text-slate-300 mb-2">
                        #{invoice.invoiceNumber}
                    </p>
                    {data.revisionNote && (
                        <div className="inline-block bg-amber-400 text-slate-950 px-2.5 py-1 rounded text-[10px] font-bold">
                            {data.revisionNote}
                        </div>
                    )}
                </div>
            </div>

            {/* 5-BOX INVOICE METADATA STRIP */}
            <div className="grid grid-cols-2 sm:grid-cols-5 bg-slate-50 border border-slate-200 rounded-lg mb-5 divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
                <div className="p-3">
                    <p className="text-[10px] font-bold text-slate-500 uppercase mb-1">
                        INVOICE NO.
                    </p>
                    <p className="text-xs font-bold text-slate-900 font-mono">
                        {invoice.invoiceNumber}
                    </p>
                </div>
                <div className="p-3">
                    <p className="text-[10px] font-bold text-slate-500 uppercase mb-1">
                        PURCHASE ORDER
                    </p>
                    <p className="text-xs font-bold text-blue-600 font-mono">
                        {purchaseOrderNumber || '—'}
                    </p>
                </div>
                <div className="p-3">
                    <p className="text-[10px] font-bold text-slate-500 uppercase mb-1">
                        ISSUE DATE
                    </p>
                    <p className="text-xs font-bold text-slate-900">
                        {invoice.issueDate || '—'}
                    </p>
                </div>
                <div className="p-3">
                    <p className="text-[10px] font-bold text-slate-500 uppercase mb-1">
                        DUE DATE
                    </p>
                    <p className="text-xs font-bold text-slate-900">
                        {invoice.dueDate || '—'}
                    </p>
                </div>
                <div className="p-3 col-span-2 sm:col-span-1">
                    <p className="text-[10px] font-bold text-slate-500 uppercase mb-1">
                        AMOUNT DUE
                    </p>
                    <p className="text-sm font-extrabold text-blue-600">
                        {formatCurrency(amountDue, currency)}
                    </p>
                </div>
            </div>

            {/* BILL TO / SHIP TO / REFERENCES */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-6 text-xs">
                <div className="border border-slate-200 border-t-4 border-t-blue-600 rounded-lg p-3.5 bg-white">
                    <p className="text-[11px] font-bold text-blue-600 uppercase mb-1.5">
                        BILL TO
                    </p>
                    <p className="font-bold text-slate-900 mb-0.5">{clientName}</p>
                    {clientAddress && (
                        <p className="text-[11px] text-slate-600 whitespace-pre-line">
                            {clientAddress}
                        </p>
                    )}
                    {(invoice.clientEmail || invoice.patientEmail) && (
                        <p className="text-[11px] text-slate-500 mt-0.5">
                            {invoice.clientEmail || invoice.patientEmail}
                        </p>
                    )}
                    {(invoice.clientPhone || invoice.patientPhone) && (
                        <p className="text-[11px] text-slate-500">
                            {invoice.clientPhone || invoice.patientPhone}
                        </p>
                    )}
                </div>

                <div className="border border-slate-200 border-t-4 border-t-blue-600 rounded-lg p-3.5 bg-white">
                    <p className="text-[11px] font-bold text-blue-600 uppercase mb-1.5">
                        SHIP TO (END CUSTOMER)
                    </p>
                    <p className="font-bold text-slate-900 mb-0.5">
                        {data.shipToName || clientName}
                    </p>
                    <p className="text-[11px] text-slate-600 whitespace-pre-line">
                        {data.shipToAddress || clientAddress || '—'}
                    </p>
                    {data.shipToAttention && (
                        <p className="text-[11px] text-slate-500 mt-1">
                            Attn: {data.shipToAttention}
                        </p>
                    )}
                </div>

                <div className="border border-slate-200 border-t-4 border-t-blue-600 rounded-lg p-3.5 bg-white space-y-0.5 text-[11px]">
                    <p className="text-[11px] font-bold text-blue-600 uppercase mb-1.5">
                        REFERENCES
                    </p>
                    <p>
                        <span className="text-slate-500">PO Number:</span>{' '}
                        <strong>{purchaseOrderNumber || '—'}</strong>
                    </p>
                    <p>
                        <span className="text-slate-500">Customer PO:</span>{' '}
                        {data.customerPONumber || '—'}
                    </p>
                    <p>
                        <span className="text-slate-500">Vendor code:</span>{' '}
                        {data.vendorCode || '—'}
                    </p>
                    <p>
                        <span className="text-slate-500">Quote:</span>{' '}
                        {data.quoteNumber || '—'}
                    </p>
                    {data.vendorName && (
                        <p>
                            <span className="text-slate-500">Vendor:</span> {data.vendorName}
                        </p>
                    )}
                </div>
            </div>

            {/* ITEMS SUPPLIED TABLE */}
            <div className="mb-5">
                <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider mb-2">
                    ITEMS SUPPLIED
                </h3>
                <div className="overflow-x-auto rounded-lg border border-slate-200">
                    <table className="w-full text-left border-collapse text-xs">
                        <thead>
                            <tr className="bg-slate-900 text-white text-[10px] font-bold uppercase">
                                <th className="py-2.5 px-3 w-20">PO LINE</th>
                                <th className="py-2.5 px-3">DESCRIPTION</th>
                                <th className="py-2.5 px-3 w-28">CATALOG NO.</th>
                                <th className="py-2.5 px-3 w-16 text-right">QTY</th>
                                <th className="py-2.5 px-3 w-28 text-right">UNIT PRICE</th>
                                <th className="py-2.5 px-3 w-28 text-right">AMOUNT</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200">
                            {items.map((item, index) => (
                                <tr
                                    key={item.id || index}
                                    className={index % 2 === 1 ? 'bg-slate-50' : 'bg-white'}
                                >
                                    <td className="py-2.5 px-3 font-mono text-[11px] text-slate-600">
                                        {item.poLine}
                                    </td>
                                    <td className="py-2.5 px-3 font-medium text-slate-900">
                                        {item.description}
                                    </td>
                                    <td className="py-2.5 px-3 font-mono text-[11px] text-slate-600">
                                        {item.catalogNo}
                                    </td>
                                    <td className="py-2.5 px-3 text-right">{item.quantity}</td>
                                    <td className="py-2.5 px-3 text-right">
                                        {formatCurrency(item.rate, currency)}
                                    </td>
                                    <td className="py-2.5 px-3 text-right font-semibold">
                                        {formatCurrency(item.total, currency)}
                                    </td>
                                </tr>
                            ))}
                            {freight > 0 && (
                                <tr className="bg-white">
                                    <td className="py-2.5 px-3 font-mono text-[11px]">—</td>
                                    <td className="py-2.5 px-3">
                                        <p className="font-medium">Prepaid freight</p>
                                        {data.submissionNote && (
                                            <p className="text-[10px] text-slate-500">
                                                {data.submissionNote}
                                            </p>
                                        )}
                                    </td>
                                    <td className="py-2.5 px-3">—</td>
                                    <td className="py-2.5 px-3 text-right">1</td>
                                    <td className="py-2.5 px-3 text-right">
                                        {formatCurrency(freight, currency)}
                                    </td>
                                    <td className="py-2.5 px-3 text-right font-semibold">
                                        {formatCurrency(freight, currency)}
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* TOTALS SUMMARY */}
            <div className="flex justify-end mb-5">
                <div className="w-full sm:w-1/2 bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-1.5 text-xs">
                    <div className="flex justify-between">
                        <span className="text-slate-500">Goods</span>
                        <span className="font-semibold">{formatCurrency(goodsSubtotal, currency)}</span>
                    </div>
                    {freight > 0 && (
                        <div className="flex justify-between">
                            <span className="text-slate-500">Prepaid freight</span>
                            <span className="font-semibold">{formatCurrency(freight, currency)}</span>
                        </div>
                    )}
                    {invoice.discountAmount > 0 && (
                        <div className="flex justify-between text-emerald-700">
                            <span>Discount ({invoice.discountPercentage}%)</span>
                            <span>-{formatCurrency(invoice.discountAmount, currency)}</span>
                        </div>
                    )}
                    <div className="flex justify-between">
                        <span className="text-slate-500">Tax</span>
                        <span>
                            {invoice.taxAmount > 0
                                ? formatCurrency(invoice.taxAmount, currency)
                                : '—'}
                        </span>
                    </div>
                    <div className="flex justify-between border-t-2 border-slate-900 pt-2 text-sm font-bold text-slate-900">
                        <span>Amount due ({currency})</span>
                        <span className="text-blue-600">{formatCurrency(totalAmount, currency)}</span>
                    </div>
                    {invoice.amountPaid > 0 && (
                        <>
                            <div className="flex justify-between text-slate-500">
                                <span>Amount paid</span>
                                <span>{formatCurrency(invoice.amountPaid, currency)}</span>
                            </div>
                            <div className="flex justify-between font-bold text-slate-900">
                                <span>Balance due</span>
                                <span>{formatCurrency(amountDue, currency)}</span>
                            </div>
                        </>
                    )}
                </div>
            </div>

            {/* VARIANCE / CUSTOM NOTE */}
            {(data.varianceNote || invoice.notes) && (
                <div className="bg-blue-50/80 border-l-4 border-blue-600 p-3.5 rounded-r-lg mb-5 text-xs">
                    <p className="font-bold text-slate-900 mb-1">
                        {data.varianceNote ? 'NOTE' : 'NOTES'}
                    </p>
                    <p className="text-[11px] text-slate-700 leading-relaxed">
                        {data.varianceNote || invoice.notes}
                    </p>
                </div>
            )}

            {/* INVOICE AND PAYMENT TERMS */}
            <div className="border-t border-slate-200 pt-4 mb-6">
                <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider mb-3">
                    INVOICE AND PAYMENT TERMS
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 text-[11px]">
                    <div className="space-y-2">
                        <div>
                            <p className="font-bold text-slate-900">Submission</p>
                            <p className="text-slate-500">
                                {data.submissionNote ||
                                    'Invoice submitted according to the customer purchase order instructions.'}
                            </p>
                        </div>
                        <div>
                            <p className="font-bold text-slate-900">Payment terms</p>
                            <p className="text-slate-500">
                                {invoice.paymentTerms ||
                                    'Payment due according to invoice terms.'}
                            </p>
                        </div>
                    </div>
                    <div className="space-y-2">
                        <div>
                            <p className="font-bold text-slate-900">Revision</p>
                            <p className="text-slate-500">
                                {data.revisionNote ||
                                    'This invoice reflects the latest issued revision.'}
                            </p>
                        </div>
                        <div>
                            <p className="font-bold text-slate-900">Remittance</p>
                            <p className="text-slate-500">
                                {data.remittanceNote ||
                                    `For payment details, contact ${companyEmail || 'the billing department'}.`}
                            </p>
                        </div>
                    </div>
                </div>
            </div>

            {/* FOOTER */}
            <div className="border-t border-slate-200 pt-3 flex flex-col sm:flex-row justify-between text-[10px] text-slate-400">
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

/* ─────────────────────────── LIVE PDF VIEWER (Template 3) ─────────────────────────── */

export const InvoicePdfT3LiveViewer: React.FC<{
    invoice: InvoicePdfT3Data;
}> = ({ invoice }) => {
    const [blobUrl, setBlobUrl] = useState<string | null>(null);
    const [loading, setLoading] = useState<boolean>(true);

    useEffect(() => {
        let active = true;
        let currentUrl: string | null = null;
        setLoading(true);

        pdf(<InvoicePdfT3 invoice={invoice} template="template3" />)
            .toBlob()
            .then((blob) => {
                if (!active) return;
                currentUrl = URL.createObjectURL(blob);
                setBlobUrl(currentUrl);
                setLoading(false);
            })
            .catch((err) => {
                console.error('Error rendering T3 PDF preview:', err);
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
                Generating live PDF preview (Template 3: Modern Executive)...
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
                title="Invoice PDF T3 Preview"
                className="w-full h-[820px] border-0"
            />
        </div>
    );
};

export default InvoicePdfT3;
