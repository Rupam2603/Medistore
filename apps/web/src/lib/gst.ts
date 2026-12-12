export interface GstBreakdownItem {
  gstRate: number;
  taxableAmount: number;
  taxAmount: number;
}

interface CartGstLineItem {
  unitRate: number;
  quantity: number;
  gstRate?: number;
  taxAmount?: number;
}

/** Group cart items by their original product GST rate so the UI can show an exact slab breakdown. */
export function getCartGstBreakdown(items: CartGstLineItem[]): GstBreakdownItem[] {
  const map = new Map<number, { taxableAmount: number; taxAmount: number }>();

  for (const item of items) {
    const rate = Number(item.gstRate ?? 0);
    const taxable = Number((item.unitRate * item.quantity).toFixed(2));
    const tax = Number((item.taxAmount ?? (taxable * rate) / 100).toFixed(2));
    const existing = map.get(rate) ?? { taxableAmount: 0, taxAmount: 0 };
    existing.taxableAmount = Number((existing.taxableAmount + taxable).toFixed(2));
    existing.taxAmount = Number((existing.taxAmount + tax).toFixed(2));
    map.set(rate, existing);
  }

  return Array.from(map.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([gstRate, totals]) => ({
      gstRate,
      taxableAmount: totals.taxableAmount,
      taxAmount: totals.taxAmount,
    }));
}
