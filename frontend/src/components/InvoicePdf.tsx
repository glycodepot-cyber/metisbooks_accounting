// InvoicePdf.tsx — Unified Invoice PDF & Preview Dispatcher (T1, T2, T3)
import React from 'react';
import type { Invoice } from '../pages/Invoice';

import InvoicePdfT1, {
    InvoiceTemplateOnePreview,
    InvoicePdfT1LiveViewer,
    type InvoicePdfT1Data,
} from './templates/InvoicePdfT1';
import InvoicePdfT2, {
    InvoiceTemplateTwoPreview,
    InvoicePdfT2LiveViewer,
    type InvoicePdfT2Data,
} from './templates/InvoicePdfT2';
import InvoicePdfT3, {
    InvoiceTemplateThreePreview,
    InvoicePdfT3LiveViewer,
    type InvoicePdfT3Data,
} from './templates/InvoicePdfT3';

export type InvoiceTemplateId = 'template1' | 'template2' | 'template3';

export type InvoicePdfItem = NonNullable<Invoice['items']>[number] & {
    poLine?: string;
    catalogNo?: string;
};

export type InvoicePdfData = Omit<Invoice, 'items'> & {
    items?: InvoicePdfItem[];
    template?: InvoiceTemplateId;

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

export interface InvoicePdfProps {
    invoice: Invoice | InvoicePdfData;
    template?: InvoiceTemplateId;
}

/**
 * Unified @react-pdf/renderer Document dispatcher across T1, T2, and T3.
 */
const InvoicePdf = ({ invoice, template }: InvoicePdfProps) => {
    const data = invoice as InvoicePdfData;
    const activeTemplate: InvoiceTemplateId = template || data.template || 'template2';

    if (activeTemplate === 'template1') {
        return <InvoicePdfT1 invoice={data as InvoicePdfT1Data} template="template1" />;
    }

    if (activeTemplate === 'template3') {
        return <InvoicePdfT3 invoice={data as InvoicePdfT3Data} template="template3" />;
    }

    return <InvoicePdfT2 invoice={data as InvoicePdfT2Data} template="template2" />;
};

/**
 * Unified HTML / Printable Preview dispatcher across T1, T2, and T3.
 */
export const InvoiceTemplatePreview: React.FC<{
    invoice: Invoice | InvoicePdfData;
    template: InvoiceTemplateId;
}> = ({ invoice, template }) => {
    if (template === 'template1') {
        return <InvoiceTemplateOnePreview invoice={invoice as InvoicePdfT1Data} />;
    }
    if (template === 'template3') {
        return <InvoiceTemplateThreePreview invoice={invoice as InvoicePdfT3Data} />;
    }
    return <InvoiceTemplateTwoPreview invoice={invoice as InvoicePdfT2Data} />;
};

/**
 * Unified Live PDF Iframe Viewer dispatcher across T1, T2, and T3.
 */
export const InvoicePdfLiveViewer: React.FC<{
    invoice: InvoicePdfData;
    template: InvoiceTemplateId;
}> = ({ invoice, template }) => {
    if (template === 'template1') {
        return <InvoicePdfT1LiveViewer invoice={invoice as InvoicePdfT1Data} />;
    }
    if (template === 'template3') {
        return <InvoicePdfT3LiveViewer invoice={invoice as InvoicePdfT3Data} />;
    }
    return <InvoicePdfT2LiveViewer invoice={invoice as InvoicePdfT2Data} />;
};

export {
    InvoicePdfT1,
    InvoicePdfT2,
    InvoicePdfT3,
    InvoiceTemplateOnePreview,
    InvoiceTemplateTwoPreview,
    InvoiceTemplateThreePreview,
    InvoicePdfT1LiveViewer,
    InvoicePdfT2LiveViewer,
    InvoicePdfT3LiveViewer,
    type InvoicePdfT1Data,
    type InvoicePdfT2Data,
    type InvoicePdfT3Data,
};

export default InvoicePdf;
