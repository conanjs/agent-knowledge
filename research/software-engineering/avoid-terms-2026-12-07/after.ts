import type { Invoice } from "./invoice";
// Billing module: a finance clerk approves an invoice before it is sent.
export class InvoiceApprover {
  approve(invoice: Invoice, approverId: string): boolean { return invoice.approverId === approverId; }
}
