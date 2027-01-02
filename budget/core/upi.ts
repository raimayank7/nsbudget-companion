/* Payment details and UPI (owner 6 Dec 2026). The QR holds the standard UPI payment link, which every UPI app (GPay, PhonePe,
   Paytm, BHIM and bank apps) opens to pay this UPI ID; with an amount, the payer sees it filled in. Pure, so it can be tested. */
import type { PayInfo } from './extras';
import { budgetCurrency } from './money';

/* paise to the UPI amount text, such as 450.00 */
export function upiLink(p: { upi: string; name: string; amount?: number; note?: string }): string {
  const q = new URLSearchParams({ pa: p.upi, pn: p.name.slice(0, 50), cu: 'INR' });
  /* UPI pays only in rupees: an amount of a budget in another currency is left out, never sent as rupees */
  if (p.amount && p.amount > 0 && budgetCurrency() === 'INR') q.set('am', (p.amount / 100).toFixed(2));
  if (p.note) q.set('tn', p.note.slice(0, 50));
  return 'upi://pay?' + q.toString().replace(/\+/g, '%20');
}

/* The details as a message to send, one per line, leaving out what is empty. */
export function payText(p: PayInfo, accountName: string): string {
  const lines = [
    p.holder && `Name: ${p.holder}`,
    (p.bank || accountName) && `Bank: ${p.bank || accountName}`,
    p.number && `Account number: ${p.number}`,
    p.ifsc && `IFSC: ${p.ifsc}`,
    p.branch && `Branch: ${p.branch}`,
    p.upi && `UPI ID: ${p.upi}`,
  ].filter(Boolean);
  return lines.join('\n');
}

/* 123456789012 -> •••• 9012, for showing on screen */
export const masked = (n: string): string => (n.length > 4 ? '•••• ' + n.slice(-4) : n);
