import { FIELDS, mapPolicyLandscape, type Counterfactual, type Facts, type Interval, type Policy, type PolicyLandscape } from './policy.ts';

export type PlotPoint = Readonly<{ price: number; risk: number }>;

function safeNumber(value: number | undefined, min: number, max: number): number | undefined {
  return value !== undefined && Number.isSafeInteger(value) && value >= min && value <= max ? value : undefined;
}

function priceWindow(budget: number | undefined, values: readonly number[]): Interval {
  const anchor = budget ?? values[0] ?? 100_000;
  const padding = Math.max(10_000, Math.round(anchor * .2));
  const floor = Math.min(anchor - padding, ...values);
  const ceiling = Math.max(anchor + padding, ...values);
  const round = Math.max(1_000, 10 ** Math.floor(Math.log10(Math.max(1, padding / 3))));
  return {
    min: Math.max(FIELDS.price.min, Math.floor(floor / round) * round),
    max: Math.min(FIELDS.price.max, Math.ceil(ceiling / round) * round),
  };
}

function boundarySegments({ boundaries, prices, risks, cells }: PolicyLandscape) {
  return boundaries.flatMap(({ field, value }) => {
    const horizontal = field === 'risk';
    const fixedAxis = horizontal ? risks : prices;
    const travelingAxis = horizontal ? prices : risks;
    const index = fixedAxis.findIndex(({ min }) => min === value);
    const spans: Interval[] = [];
    for (const [position, interval] of travelingAxis.entries()) {
      const changesOutcome = horizontal ? cells[position][index - 1] !== cells[position][index]
        : cells[index - 1][position] !== cells[index][position];
      if (!changesOutcome) continue;
      const previous = spans.at(-1);
      if (previous?.max === interval.min - 1) spans[spans.length - 1] = { min: previous.min, max: interval.max };
      else spans.push(interval);
    }
    return spans.map((span) => ({ field, value, span }));
  });
}

export function createDecisionLandscape(policy: Policy, facts: Facts, counterfactual: Counterfactual, riskBand: number, sourcePrice?: number) {
  const price = safeNumber(facts.price, FIELDS.price.min, FIELDS.price.max);
  const risk = safeNumber(facts.risk, FIELDS.risk.min, FIELDS.risk.max);
  const budget = safeNumber(facts.budget, FIELDS.budget.min, FIELDS.budget.max);
  const active = price === undefined || risk === undefined ? undefined : { price, risk };
  let target: PlotPoint | undefined;
  if (active && counterfactual.status === 'exact' && counterfactual.changes.length) {
    target = {
      price: counterfactual.changes.find(({ field }) => field === 'price')?.to ?? active.price,
      risk: counterfactual.changes.find(({ field }) => field === 'risk')?.to ?? active.risk,
    };
  }
  const range = {
    price: priceWindow(budget, [price, target?.price, sourcePrice].filter((value): value is number => value !== undefined)),
    risk: { min: FIELDS.risk.min, max: FIELDS.risk.max },
  };
  const band = Number.isFinite(riskBand) ? Math.min(100, Math.max(0, Math.round(riskBand))) : 0;
  const uncertainty = active && band > 0 ? {
    min: Math.max(range.risk.min, active.risk - band),
    max: Math.min(range.risk.max, active.risk + band),
  } : undefined;
  const map = mapPolicyLandscape(policy, facts, range);
  return { ...map, segments: boundarySegments(map), active, target, range, uncertainty };
}
