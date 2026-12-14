// InvoicePdfT1.tsx — Template 1 (Classic MetisSuite Standard Invoice)
import React, { useState, useEffect } from 'react';
import { useOrgLogoUrl } from '../../lib/orgLogo';
import {
    Page,
    Text,
    View,
    Document,
    StyleSheet,
    pdf,
} from '@react-pdf/renderer';

import type { Invoice, InvoiceStatus } from '../../pages/Invoice';

export type InvoiceTemplateOneId = 'template1';

export type InvoicePdfT1Item = NonNullable<Invoice['items']>[number] & {
    poLine?: string;
    catalogNo?: string;
};

export type InvoicePdfT1Data = Omit<Invoice, 'items'> & {
    items?: InvoicePdfT1Item[];
    template?: InvoiceTemplateOneId;
    currencyCode?: string;
    companyLogo?: string;
    website?: string;
};

export interface InvoicePdfT1Props {
    invoice: Invoice | InvoicePdfT1Data;
    template?: InvoiceTemplateOneId;
}

const GREEN = '#087443';
const DARK = '#1E293B';
const MUTED = '#64748B';
const BORDER = '#E2E8F0';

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
        paddingTop: 32,
        paddingHorizontal: 36,
        paddingBottom: 42,
        fontFamily: 'Helvetica',
        fontSize: 9,
        color: DARK,
        lineHeight: 1.4,
    },
    header: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        borderBottomWidth: 1,
        borderBottomColor: BORDER,
        paddingBottom: 16,
        marginBottom: 18,
    },
    companyBlock: {
        width: '55%',
    },
    companyName: {
        fontSize: 13,
        fontWeight: 'bold',
        color: DARK,
        marginBottom: 4,
    },
    companyDetails: {
        fontSize: 8.5,
        color: MUTED,
        lineHeight: 1.5,
    },
    titleBlock: {
        width: '40%',
        alignItems: 'flex-end',
        textAlign: 'right',
    },
    invoiceTitle: {
        fontSize: 22,
        fontWeight: 'bold',
        color: DARK,
        marginBottom: 4,
    },
    invoiceNumber: {
        fontSize: 10,
        fontWeight: 'bold',
        color: '#334155',
    },
    statusBadge: {
        marginTop: 6,
        paddingVertical: 2,
        paddingHorizontal: 8,
        borderRadius: 8,
        backgroundColor: '#F1F5F9',
        fontSize: 7.5,
        fontWeight: 'bold',
        textTransform: 'uppercase',
    },
    billSection: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        gap: 10,
        borderBottomWidth: 1,
        borderBottomColor: BORDER,
        paddingBottom: 16,
        marginBottom: 18,
    },
    billToCol: {
        width: '36%',
    },
    shipToCol: {
        width: '34%',
    },
    sectionLabel: {
        fontSize: 7.5,
        fontWeight: 'bold',
        color: '#94A3B8',
        textTransform: 'uppercase',
        marginBottom: 4,
    },
    clientName: {
        fontSize: 11,
        fontWeight: 'bold',
        color: DARK,
        marginBottom: 3,
    },
    infoText: {
        fontSize: 8.5,
        color: '#475569',
        lineHeight: 1.45,
    },
    datesCol: {
        width: '40%',
        alignItems: 'flex-end',
    },
    dateRow: {
        flexDirection: 'row',
        justifyContent: 'flex-end',
        marginBottom: 3,
    },
    dateLabel: {
        fontSize: 8.5,
        color: MUTED,
        marginRight: 6,
    },
    dateValue: {
        fontSize: 8.5,
        fontWeight: 'bold',
        color: DARK,
    },
    table: {
        marginBottom: 18,
        borderBottomWidth: 1,
        borderBottomColor: BORDER,
        paddingBottom: 10,
    },
    tableHeader: {
        flexDirection: 'row',
        borderBottomWidth: 1,
        borderBottomColor: BORDER,
        paddingVertical: 6,
    },
    tableHeaderText: {
        fontSize: 7.5,
        fontWeight: 'bold',
        color: '#94A3B8',
        textTransform: 'uppercase',
    },
    tableRow: {
        flexDirection: 'row',
        paddingVertical: 8,
        borderBottomWidth: 0.5,
        borderBottomColor: '#F1F5F9',
        alignItems: 'center',
    },
    summaryGrid: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        paddingTop: 8,
    },
    notesCol: {
        width: '50%',
    },
    totalsCol: {
        width: '42%',
    },
    summaryRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        paddingVertical: 3,
    },
    summaryLabel: {
        fontSize: 8.5,
        color: MUTED,
    },
    summaryValue: {
        fontSize: 8.5,
        fontWeight: 'bold',
        color: DARK,
        textAlign: 'right',
    },
    totalRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        borderTopWidth: 1,
        borderTopColor: BORDER,
        paddingTop: 6,
        marginTop: 4,
        marginBottom: 4,
    },
    totalLabel: {
        fontSize: 10,
        fontWeight: 'bold',
        color: DARK,
    },
    totalValue: {
        fontSize: 10,
        fontWeight: 'bold',
        color: DARK,
    },
    footer: {
        position: 'absolute',
        bottom: 20,
        left: 36,
        right: 36,
        borderTopWidth: 1,
        borderTopColor: BORDER,
        paddingTop: 8,
        textAlign: 'center',
    },
    footerText: {
        fontSize: 7.5,
        color: '#94A3B8',
        textAlign: 'center',
    },
});

export const InvoicePdfT1 = ({ invoice }: InvoicePdfT1Props) => {
    const data = invoice as InvoicePdfT1Data;
    const companyName = invoice.companyName || invoice.practiceName || '';
    const companyAddress = invoice.companyAddress || invoice.practiceAddress || '';
    const companyEmail = invoice.companyEmail || invoice.practiceEmail || '';
    const companyPhone = invoice.companyPhone || invoice.practicePhone || '';
    const clientName = invoice.clientName || invoice.patientName || 'Valued Client';
    const clientEmail = invoice.clientEmail || invoice.patientEmail || '';
    const clientPhone = invoice.clientPhone || invoice.patientPhone || '';
    const clientAddress = invoice.clientAddress || invoice.patientAddress || '';
    const currency = data.currencyCode || 'USD';
    const items = data.items || [];

    return (
        <Document>
            <Page size="A4" style={styles.page} wrap>
                {/* Header */}
                <View style={styles.header}>
                    <View style={styles.companyBlock}>
                        <Text style={styles.companyName}>{companyName}</Text>
                        {companyAddress ? (
                            <Text style={styles.companyDetails}>{companyAddress}</Text>
                        ) : null}
                        <Text style={styles.companyDetails}>
                            {[companyEmail, companyPhone].filter(Boolean).join(' • ')}
                        </Text>
                    </View>
                    <View style={styles.titleBlock}>
                        <Text style={styles.invoiceTitle}>INVOICE</Text>
                        <Text style={styles.invoiceNumber}>{invoice.invoiceNumber}</Text>
                        <Text style={styles.statusBadge}>{invoice.status}</Text>
                    </View>
                </View>

                {/* Bill To, Ship To & Dates */}
                <View style={styles.billSection}>
                    <View style={styles.billToCol}>
                        <Text style={styles.sectionLabel}>Bill To:</Text>
                        <Text style={styles.clientName}>{clientName}</Text>
                        {clientEmail ? <Text style={styles.infoText}>{clientEmail}</Text> : null}
                        {clientPhone ? <Text style={styles.infoText}>{clientPhone}</Text> : null}
                        {clientAddress ? (
                            <Text style={[styles.infoText, { marginTop: 2 }]}>{clientAddress}</Text>
                        ) : null}
                    </View>
                    <View style={styles.shipToCol}>
                        <Text style={styles.sectionLabel}>Ship To:</Text>
                        <Text style={styles.infoText}>
                            {data.shipToAddress || clientAddress || '—'}
                        </Text>
                    </View>
                    <View style={styles.datesCol}>
                        <View style={styles.dateRow}>
                            <Text style={styles.dateLabel}>Invoice Date:</Text>
                            <Text style={styles.dateValue}>{invoice.issueDate || '—'}</Text>
                        </View>
                        <View style={styles.dateRow}>
                            <Text style={styles.dateLabel}>Payment Due:</Text>
                            <Text style={styles.dateValue}>{invoice.dueDate || '—'}</Text>
                        </View>
                    </View>
                </View>

                {/* Line Items Table */}
                <View style={styles.table}>
                    <View style={styles.tableHeader}>
                        <Text style={[styles.tableHeaderText, { width: '18%' }]}>Code</Text>
                        <Text style={[styles.tableHeaderText, { width: '42%' }]}>Description</Text>
                        <Text style={[styles.tableHeaderText, { width: '12%', textAlign: 'right' }]}>Qty</Text>
                        <Text style={[styles.tableHeaderText, { width: '14%', textAlign: 'right' }]}>Rate</Text>
                        <Text style={[styles.tableHeaderText, { width: '14%', textAlign: 'right' }]}>Amount</Text>
                    </View>
                    {items.map((item, idx) => (
                        <View key={item.id || idx} style={styles.tableRow}>
                            <Text style={{ width: '18%', color: '#475569' }}>{item.code || '—'}</Text>
                            <Text style={{ width: '42%', fontWeight: 'bold' }}>{item.description}</Text>
                            <Text style={{ width: '12%', textAlign: 'right' }}>{item.quantity}</Text>
                            <Text style={{ width: '14%', textAlign: 'right' }}>
                                {formatCurrency(item.rate, currency)}
                            </Text>
                            <Text style={{ width: '14%', textAlign: 'right', fontWeight: 'bold' }}>
                                {formatCurrency(item.total, currency)}
                            </Text>
                        </View>
                    ))}
                </View>

                {/* Summary & Notes */}
                <View style={styles.summaryGrid}>
                    <View style={styles.notesCol}>
                        <Text style={[styles.sectionLabel, { color: '#64748B' }]}>
                            Notes & Terms of Service:
                        </Text>
                        <Text style={styles.infoText}>{invoice.notes || 'None provided.'}</Text>
                        {invoice.paymentTerms ? (
                            <Text style={[styles.infoText, { marginTop: 6, fontSize: 7.5, color: '#94A3B8' }]}>
                                Terms: {invoice.paymentTerms}
                            </Text>
                        ) : null}
                    </View>

                    <View style={styles.totalsCol}>
                        <View style={styles.summaryRow}>
                            <Text style={styles.summaryLabel}>Subtotal:</Text>
                            <Text style={styles.summaryValue}>
                                {formatCurrency(invoice.subtotal, currency)}
                            </Text>
                        </View>
                        {invoice.discountAmount > 0 ? (
                            <View style={styles.summaryRow}>
                                <Text style={[styles.summaryLabel, { color: GREEN }]}>
                                    Discount ({invoice.discountPercentage}%):
                                </Text>
                                <Text style={[styles.summaryValue, { color: GREEN }]}>
                                    -{formatCurrency(invoice.discountAmount, currency)}
                                </Text>
                            </View>
                        ) : null}
                        {invoice.taxAmount > 0 ? (
                            <View style={styles.summaryRow}>
                                <Text style={styles.summaryLabel}>Tax ({invoice.taxPercentage}%):</Text>
                                <Text style={styles.summaryValue}>
                                    +{formatCurrency(invoice.taxAmount, currency)}
                                </Text>
                            </View>
                        ) : null}
                        <View style={styles.totalRow}>
                            <Text style={styles.totalLabel}>Total Amount:</Text>
                            <Text style={styles.totalValue}>
                                {formatCurrency(invoice.total, currency)}
                            </Text>
                        </View>
                        <View style={styles.summaryRow}>
                            <Text style={styles.summaryLabel}>Amount Paid:</Text>
                            <Text style={styles.summaryValue}>
                                {formatCurrency(invoice.amountPaid, currency)}
                            </Text>
                        </View>
                        <View style={styles.summaryRow}>
                            <Text style={[styles.summaryLabel, { fontWeight: 'bold', color: DARK }]}>
                                Balance Due:
                            </Text>
                            <Text
                                style={[
                                    styles.summaryValue,
                                    { color: invoice.balanceDue > 0 ? '#D97706' : GREEN },
                                ]}
                            >
                                {formatCurrency(invoice.balanceDue, currency)}
                            </Text>
                        </View>
                    </View>
                </View>

                {/* Footer */}
                <View style={styles.footer} fixed>
                    <Text style={styles.footerText}>
                        Generated by MetisSuite Cloud Solutions • For payment questions contact{' '}
                        {companyEmail}
                    </Text>
                </View>
            </Page>
        </Document>
    );
};

/* ─────────────────────────── HTML PREVIEW (Template 1) ─────────────────────────── */

const getStatusBadge = (st: InvoiceStatus) => {
    switch (st) {
        case 'paid':
            return (
                <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800 border border-emerald-200">
                    Paid
                </span>
            );
        case 'sent':
            return (
                <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-100 text-blue-800 border border-blue-200">
                    Sent
                </span>
            );
        case 'overdue':
            return (
                <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-rose-100 text-rose-800 border border-rose-200">
                    Overdue
                </span>
            );
        default:
            return (
                <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-700 border border-slate-300">
                    Draft
                </span>
            );
    }
};

export const InvoiceTemplateOnePreview: React.FC<{
    invoice: Invoice | InvoicePdfT1Data;
}> = ({ invoice }) => {
    const data = invoice as InvoicePdfT1Data;
    const orgLogoUrl = useOrgLogoUrl();
    const currency = data.currencyCode || 'USD';
    const items = data.items || [];

    return (
        <div
            id="printable-invoice-document"
            className="bg-white p-8 sm:p-12 rounded-2xl border border-slate-200 shadow-md max-w-4xl mx-auto text-slate-900 print:border-none print:shadow-none print:p-0 print:m-0 print:max-w-none print:w-full print:rounded-none"
        >
            {/* Invoice Top Header */}
            <div className="flex justify-between items-start border-b border-slate-200 pb-8">
                <div>
                    {orgLogoUrl && (
                        <img
                            src={orgLogoUrl}
                            alt={invoice.companyName || invoice.practiceName || 'Business Logo'}
                            className="h-11 w-auto max-w-[210px] object-contain rounded-lg mb-3 shadow-2xs"
                        />
                    )}
                    <h2 className="text-sm font-bold text-slate-800">
                        {invoice.companyName || invoice.practiceName || ''}
                    </h2>
                    <p className="text-xs text-slate-500 whitespace-pre-line mt-0.5">
                        {invoice.companyAddress || invoice.practiceAddress}
                    </p>
                    <p className="text-xs text-slate-500">
                        {invoice.companyEmail || invoice.practiceEmail} •{' '}
                        {invoice.companyPhone || invoice.practicePhone}
                    </p>
                </div>

                <div className="text-right">
                    <h1 className="text-2xl font-black text-slate-900 tracking-tight">INVOICE</h1>
                    <p className="text-sm font-mono font-bold text-slate-700 mt-1">
                        {invoice.invoiceNumber}
                    </p>
                    <div className="mt-2">{getStatusBadge(invoice.status)}</div>
                </div>
            </div>

            {/* Bill To, Ship To & Dates */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 py-6 border-b border-slate-200 text-xs">
                <div>
                    <p className="font-semibold text-slate-400 uppercase tracking-wider mb-1">
                        Bill To:
                    </p>
                    <p className="font-bold text-sm text-slate-900">
                        {invoice.clientName || invoice.patientName}
                    </p>
                    {(invoice.clientEmail || invoice.patientEmail) && (
                        <p className="text-slate-600">
                            {invoice.clientEmail || invoice.patientEmail}
                        </p>
                    )}
                    {(invoice.clientPhone || invoice.patientPhone) && (
                        <p className="text-slate-600">
                            {invoice.clientPhone || invoice.patientPhone}
                        </p>
                    )}
                    {(invoice.clientAddress || invoice.patientAddress) && (
                        <p className="text-slate-500 whitespace-pre-line mt-1">
                            {invoice.clientAddress || invoice.patientAddress}
                        </p>
                    )}
                </div>

                <div>
                    <p className="font-semibold text-slate-400 uppercase tracking-wider mb-1">
                        Ship To:
                    </p>
                    <p className="text-slate-600 whitespace-pre-line">
                        {data.shipToAddress || invoice.clientAddress || invoice.patientAddress || '—'}
                    </p>
                </div>

                <div className="space-y-1 sm:text-right">
                    <div className="flex justify-end gap-3">
                        <span className="text-slate-500">Invoice Date:</span>
                        <span className="font-semibold text-slate-800">{invoice.issueDate}</span>
                    </div>
                    <div className="flex justify-end gap-3">
                        <span className="text-slate-500">Payment Due:</span>
                        <span className="font-semibold text-slate-800">{invoice.dueDate}</span>
                    </div>
                </div>
            </div>

            {/* Line Items Table */}
            <div className="py-6 border-b border-slate-200">
                <table className="w-full text-left border-collapse text-xs">
                    <thead>
                        <tr className="border-b border-slate-200 text-slate-400 font-semibold uppercase tracking-wider">
                            <th className="py-2">Code</th>
                            <th className="py-2">Description</th>
                            <th className="py-2 text-right">Qty</th>
                            <th className="py-2 text-right">Rate</th>
                            <th className="py-2 text-right">Amount</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                        {items.map((item) => (
                            <tr key={item.id}>
                                <td className="py-3 font-mono text-slate-600">{item.code || '—'}</td>
                                <td className="py-3 font-medium text-slate-900">
                                    {item.description}
                                </td>
                                <td className="py-3 text-right text-slate-700">{item.quantity}</td>
                                <td className="py-3 text-right text-slate-700">
                                    {formatCurrency(item.rate, currency)}
                                </td>
                                <td className="py-3 text-right font-bold text-slate-900">
                                    {formatCurrency(item.total, currency)}
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>

            {/* Summary Totals */}
            <div className="grid grid-cols-2 gap-8 py-6 border-b border-slate-200 text-xs">
                <div>
                    <p className="font-semibold text-slate-500 mb-1">
                        Notes &amp; Terms of Service:
                    </p>
                    <p className="text-slate-600 leading-relaxed">
                        {invoice.notes || 'None provided.'}
                    </p>
                    {invoice.paymentTerms && (
                        <p className="text-[11px] text-slate-400 mt-2">
                            Terms: {invoice.paymentTerms}
                        </p>
                    )}
                </div>

                <div className="space-y-2 text-right">
                    <div className="flex justify-between">
                        <span className="text-slate-500">Subtotal:</span>
                        <span className="font-semibold text-slate-800">
                            {formatCurrency(invoice.subtotal, currency)}
                        </span>
                    </div>
                    {invoice.discountAmount > 0 && (
                        <div className="flex justify-between text-emerald-600">
                            <span>Discount ({invoice.discountPercentage}%):</span>
                            <span>-{formatCurrency(invoice.discountAmount, currency)}</span>
                        </div>
                    )}
                    {invoice.taxAmount > 0 && (
                        <div className="flex justify-between text-slate-600">
                            <span>Tax ({invoice.taxPercentage}%):</span>
                            <span>+{formatCurrency(invoice.taxAmount, currency)}</span>
                        </div>
                    )}
                    <div className="flex justify-between border-t border-slate-200 pt-2 text-sm font-bold text-slate-900">
                        <span>Total Amount:</span>
                        <span className="text-primary font-black">
                            {formatCurrency(invoice.total, currency)}
                        </span>
                    </div>
                    <div className="flex justify-between text-slate-600">
                        <span>Amount Paid:</span>
                        <span>{formatCurrency(invoice.amountPaid, currency)}</span>
                    </div>
                    <div className="flex justify-between text-sm font-bold pt-1 border-t border-slate-100">
                        <span>Balance Due:</span>
                        <span
                            className={
                                invoice.balanceDue > 0 ? 'text-amber-600' : 'text-emerald-600'
                            }
                        >
                            {formatCurrency(invoice.balanceDue, currency)}
                        </span>
                    </div>
                </div>
            </div>

            {/* Footer */}
            <div className="pt-6 text-center text-xs text-slate-400">
                <p>
                    Generated by MetisSuite Cloud Solutions • For payment questions contact{' '}
                    {invoice.companyEmail || invoice.practiceEmail || ''}
                </p>
            </div>
        </div>
    );
};

/* ─────────────────────────── LIVE PDF VIEWER (Template 1) ─────────────────────────── */

export const InvoicePdfT1LiveViewer: React.FC<{
    invoice: InvoicePdfT1Data;
}> = ({ invoice }) => {
    const [blobUrl, setBlobUrl] = useState<string | null>(null);
    const [loading, setLoading] = useState<boolean>(true);

    useEffect(() => {
        let active = true;
        let currentUrl: string | null = null;
        setLoading(true);

        pdf(<InvoicePdfT1 invoice={invoice} template="template1" />)
            .toBlob()
            .then((blob) => {
                if (!active) return;
                currentUrl = URL.createObjectURL(blob);
                setBlobUrl(currentUrl);
                setLoading(false);
            })
            .catch((err) => {
                console.error('Error rendering T1 PDF preview:', err);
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
                Generating live PDF preview (Template 1: Classic Standard)...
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
                title="Invoice PDF T1 Preview"
                className="w-full h-[820px] border-0"
            />
        </div>
    );
};

export default InvoicePdfT1;
