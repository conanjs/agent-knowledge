import type { Invoice } from "./invoice";
// Billing module: validate a bill before sending.
export class BillValidator {
  validateBill(bill: Invoice, billId: string): boolean { return bill.invoiceId === billId; }
}
