import type { Facts } from './policy';

export const PRIVATE_FIELDS = ['price', 'budget', 'risk', 'riskCap', 'compliance'] as const;
export type PrivateField = typeof PRIVATE_FIELDS[number];

export const FIELD_LABELS: Record<PrivateField, string> = {
  price: 'Quoted price',
  budget: 'Approved budget',
  risk: 'Supplier risk',
  riskCap: 'Risk ceiling',
  compliance: 'Compliance checks',
};

export const WORLDS = [
  {
    id: 'original',
    name: 'Original offer',
    short: 'A',
    title: 'Emergency pump replacement',
    facts: { price: 4_850_000, budget: 4_500_000, risk: 72, riskCap: 65, compliance: true },
    sourceLines: { price: 2, budget: 3, risk: 4, riskCap: 5, compliance: 6 },
    uncertainty: 8,
    source: [
      'Case PUMP-A · Pump replacement at a distribution site. Synthetic scenario.',
      'The revised supplier quote is EUR 48,500.00, including commissioning.',
      'Approved spend ceiling for this package: EUR 45,000.00.',
      'Vendor assessment assigns a risk score of 72 out of 100.',
      'The procurement team accepts a maximum risk score of 65 out of 100.',
      'Required compliance checks passed and the certificates were verified.',
      'Internal note: the supplier may issue another offer this week.',
    ].join('\n'),
  },
  {
    id: 'revised',
    name: 'Revised offer',
    short: 'B',
    title: 'Revised supplier terms',
    facts: { price: 4_380_000, budget: 4_500_000, risk: 61, riskCap: 65, compliance: true },
    sourceLines: { price: 2, budget: 3, risk: 4, riskCap: 5, compliance: 6 },
    uncertainty: 8,
    source: [
      'Case PUMP-B · Revised procurement packet. Synthetic scenario.',
      'The supplier quote is now EUR 43,800.00 after splitting installation.',
      'Approved spend ceiling for this package: EUR 45,000.00.',
      'A fresh vendor assessment assigns a risk score of 61 out of 100.',
      'The procurement team accepts a maximum risk score of 65 out of 100.',
      'Required compliance checks passed and the certificates were verified.',
      'Internal note: risk will be rechecked before signing.',
    ].join('\n'),
  },
  {
    id: 'missing',
    name: 'Missing certificate',
    short: 'C',
    title: 'Incomplete compliance file',
    facts: { price: 4_210_000, budget: 4_500_000, risk: 54, riskCap: 65 },
    sourceLines: { price: 2, budget: 3, risk: 4, riskCap: 5 },
    uncertainty: 5,
    source: [
      'Case PUMP-C · Incomplete procurement packet. Synthetic scenario.',
      'The supplier quote is EUR 42,100.00 for the complete scope.',
      'Approved spend ceiling for this package: EUR 45,000.00.',
      'Vendor assessment assigns a risk score of 54 out of 100.',
      'The procurement team accepts a maximum risk score of 65 out of 100.',
      'Procurement has requested certificates. Compliance verification is pending.',
    ].join('\n'),
  },
] as const satisfies readonly {
  id: string; name: string; short: string; title: string; facts: Facts;
  source: string; sourceLines: Partial<Record<PrivateField, number>>; uncertainty: number;
}[];

export const formatMoney = new Intl.NumberFormat('en-IE', {
  style: 'currency', currency: 'EUR', maximumFractionDigits: 2,
});

export function formatFact(field: PrivateField, value: number | boolean | undefined) {
  if (value === undefined) return 'Unknown';
  if (typeof value === 'boolean') return value ? 'Verified' : 'Failed';
  if (field === 'price' || field === 'budget') return formatMoney.format(value / 100);
  return value + ' / 100';
}
