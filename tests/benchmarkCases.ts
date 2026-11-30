import type { Facts, Outcome } from '../src/policy.ts';

const common = { price: 82_500, budget: 80_000, risk: 72, riskCap: 65, compliance: true };
const euroAmount = new Intl.NumberFormat('en-IE', { minimumFractionDigits: 2, maximumFractionDigits: 3 });

type Scenario = Readonly<{
  id: string;
  description: string;
  facts: Facts;
  expected: Outcome;
  riskEvidence?: readonly string[];
}>;

const scenarios: readonly Scenario[] = [
  { id: 'both-over', description: 'both price and risk over limits', facts: common, expected: 'reject' },
  { id: 'one-cent-over', description: 'price only over limit by one cent', facts: { ...common, price: 80_001, risk: 65 }, expected: 'reject' },
  { id: 'one-point-over', description: 'risk only over limit by one point', facts: { ...common, price: 80_000, risk: 66 }, expected: 'review' },
  { id: 'ceilings-equal', description: 'exactly at both inclusive ceilings', facts: { ...common, price: 80_000, risk: 65 }, expected: 'approve' },
  { id: 'below-limits', description: 'strictly below both limits', facts: { ...common, price: 79_999, risk: 64 }, expected: 'approve' },
  { id: 'failed-compliance', description: 'compliance failure despite favorable economics', facts: { ...common, price: 60_000, risk: 3, compliance: false }, expected: 'reject' },
  { id: 'zeros', description: 'confirmed zero quote and zero risk', facts: { ...common, price: 0, budget: 0, risk: 0, riskCap: 0 }, expected: 'approve' },
  { id: 'quote-missing', description: 'price target arrives but quote is missing', facts: { ...common, price: undefined }, expected: 'review' },
  { id: 'risk-contradiction', description: 'report contradicts the risk estimate', facts: { ...common, risk: undefined, price: 50_000 }, expected: 'review',
    riskEvidence: ['Risk score in signed assessment: 22 out of 100.', 'Risk score in the same-day confirmation: 88 out of 100.'] },
  { id: 'compliance-missing', description: 'compliance is absent despite crossing price ceiling', facts: { ...common, compliance: undefined }, expected: 'review' },
  { id: 'compliance-only', description: 'compliance failure and missing documents', facts: { compliance: false }, expected: 'reject' },
  { id: 'risk-out-of-bounds', description: 'invalid risk despite correct price', facts: { ...common, price: 80_000, risk: 101 }, expected: 'review' },
  { id: 'fractional-cent', description: 'fractional cents are invalid', facts: { ...common, price: 79_999.5, risk: 30 }, expected: 'review' },
  { id: 'max-amount', description: 'upper integer currency domain at ceiling', facts: { ...common, price: 100_000_000_000, budget: 100_000_000_000, risk: 100, riskCap: 100 }, expected: 'approve' },
];

export const BENCHMARK_CASES = scenarios.map(({ riskEvidence, ...scenario }) => {
  const { price, budget, risk, riskCap, compliance } = scenario.facts;
  const source = [
    `Held-out synthetic procurement record ${scenario.id}.`,
    price === undefined ? 'A price quote is not yet available.' : `The supplier quote is EUR ${euroAmount.format(price / 100)}.`,
    budget === undefined ? 'The approved budget is unavailable.' : `The approved budget is EUR ${euroAmount.format(budget / 100)}.`,
    ...(riskEvidence ?? (risk === undefined ? ['The supplier risk score is unavailable.'] : [`The supplier has a risk score of ${risk} out of 100.`])),
    riskCap === undefined ? 'The maximum risk score is unavailable.' : `The maximum permitted risk score is ${riskCap} out of 100.`,
    compliance === undefined ? 'Compliance verification is pending.' : `Mandatory compliance checks ${compliance ? 'passed' : 'failed'}.`,
  ].join('\n');
  return { ...scenario, source };
});
