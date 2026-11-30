export const FIELDS = Object.freeze({
  price: Object.freeze({ label: 'Proposed price', unit: 'cents', negotiable: true, min: 0, max: 100_000_000_000 }),
  budget: Object.freeze({ label: 'Internal budget', unit: 'cents', negotiable: false, min: 0, max: 100_000_000_000 }),
  risk: Object.freeze({ label: 'Supplier risk', unit: 'points', negotiable: true, min: 0, max: 100 }),
  riskCap: Object.freeze({ label: 'Risk ceiling', unit: 'points', negotiable: false, min: 0, max: 100 }),
  compliance: Object.freeze({ label: 'Mandatory compliance', unit: 'boolean', negotiable: false }),
} as const);

export type ProcurementField = keyof typeof FIELDS;
type NumericField = Exclude<ProcurementField, 'compliance'>;
export type NegotiableField = 'price' | 'risk';
export type Facts = Partial<{ price: number; budget: number; risk: number; riskCap: number; compliance: boolean }>;
type CompleteFacts = Required<Facts>;
export type Outcome = 'approve' | 'review' | 'reject';
export type Operator = 'gt' | 'gte' | 'lt' | 'lte' | 'eq' | 'ne';
type Operand = Readonly<{ slot: NumericField; offset?: number } | { constant: number }>;
export type PolicyRule = Readonly<{
  id: string;
  when: Readonly<{ left: Readonly<{ slot: NumericField }>; op: Operator; right: Operand }>;
  outcome: 'review' | 'reject';
  explanation: string;
}>;
export type Policy = Readonly<{ version: 1; rules: readonly PolicyRule[]; fallback: Outcome }>;
export type Interval = Readonly<{ min: number; max: number }>;
export type Ranges = Partial<Record<NegotiableField, Interval>>;

type Trace = Readonly<{
  id: string;
  explanation: string;
  outcome: PolicyRule['outcome'];
  matched: boolean;
  applied: boolean;
  left: Readonly<{ slot: NumericField; value: number }>;
  right: Readonly<{ slot?: NumericField; value: number; offset?: number }>;
  op: Operator;
}>;
export type Evaluation = Readonly<{
  outcome: Outcome;
  reason: string;
  missing: readonly ProcurementField[];
  trace: readonly Trace[];
  appliedRule?: string;
}>;

export type Change = Readonly<{ field: NegotiableField; from: number; to: number; delta: number }>;
export type Counterfactual = Readonly<{
  status: 'exact' | 'already' | 'impossible' | 'unknown';
  target: Outcome;
  changes: readonly Change[];
  blockers: readonly string[];
  materialFields: readonly NegotiableField[];
  evaluatedRegions: number;
  objective: string;
  reason: string;
  nearestChange?: Readonly<{ outcome: Outcome; changes: readonly Change[] }>;
}>;
export type Assurance = Readonly<{
  status: 'stable' | 'sensitive' | 'unknown';
  current: Outcome;
  alternatives: readonly Outcome[];
  drivers: readonly NegotiableField[];
  boundaries: readonly Readonly<{ field: NegotiableField; value: number }>[];
  evaluatedRegions: number;
  reason: string;
}>;
export type PolicyLandscape = Readonly<{
  status: 'exact' | 'unknown';
  reason: string;
  current: Outcome;
  prices: readonly Interval[];
  risks: readonly Interval[];
  cells: readonly (readonly Outcome[])[];
  boundaries: readonly Readonly<{ field: NegotiableField; value: number }>[];
  evaluatedRegions: number;
}>;

const operators: readonly Operator[] = ['gt', 'gte', 'lt', 'lte', 'eq', 'ne'];
const outcomes: readonly Outcome[] = ['approve', 'review', 'reject'];
const fields = Object.keys(FIELDS) as ProcurementField[];
const verifiedPolicies = new WeakSet<Policy>();
const maximumOffset = { cents: 10_000_000, points: 100 } as const;
const gateIds = ['mandatory-compliance', 'required-evidence'];

function invalid(path: string, problem: string): never {
  throw new Error(`Invalid policy at ${path}. ${problem}`);
}

function record(value: unknown, path: string, required: readonly string[], optional: readonly string[] = []) {
  if (!value || typeof value !== 'object' || Object.getPrototypeOf(value) !== Object.prototype) {
    return invalid(path, 'Use a plain JSON object.');
  }
  const keys = Reflect.ownKeys(value);
  if (keys.some((key) => typeof key !== 'string' || ![...required, ...optional].includes(key))) {
    return invalid(path, 'Unknown properties are forbidden.');
  }
  const entries: Record<string, unknown> = Object.create(null);
  for (const key of [...required, ...optional]) {
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    if (!descriptor && optional.includes(key)) continue;
    if (!descriptor || !('value' in descriptor)) return invalid(path, `Invalid or missing ${key}.`);
    entries[key] = descriptor.value;
  }
  return entries;
}

function numericSlot(value: unknown, path: string): NumericField {
  if (value === 'compliance') return invalid(path, 'Compliance is evaluated by the immutable runtime gate.');
  if (value !== 'price' && value !== 'budget' && value !== 'risk' && value !== 'riskCap') {
    return invalid(path, 'Use an allowed procurement slot.');
  }
  return value;
}

function validInteger(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= min && value <= max;
}

export function isFactValue(field: ProcurementField, value: unknown): value is number | boolean {
  if (field === 'compliance') return typeof value === 'boolean';
  const limits = FIELDS[field];
  return validInteger(value, limits.min, limits.max);
}

function parseRule(value: unknown, index: number): PolicyRule {
  const path = `rules[${index}]`;
  const rule = record(value, path, ['id', 'when', 'outcome', 'explanation']);
  const { id, outcome, explanation } = rule;
  if (typeof id !== 'string' || !/^[a-z][a-z0-9-]{0,31}$/.test(id)) {
    return invalid(`${path}.id`, 'Use a short lowercase identifier.');
  }
  if (gateIds.includes(id)) return invalid(`${path}.id`, 'This identifier names a built-in gate.');
  if (outcome !== 'review' && outcome !== 'reject') {
    return invalid(`${path}.outcome`, 'A rule may only tighten the decision to review or reject.');
  }
  if (typeof explanation !== 'string' || !explanation.trim() || explanation.length > 160) {
    return invalid(`${path}.explanation`, 'Use a short explanation up to 160 characters.');
  }
  const when = record(rule.when, `${path}.when`, ['left', 'op', 'right']);
  const op = operators.find((candidate) => candidate === when.op);
  if (!op) return invalid(`${path}.when.op`, 'Use gt, gte, lt, lte, eq, or ne.');
  const left = numericSlot(record(when.left, `${path}.when.left`, ['slot']).slot, `${path}.when.left.slot`);
  const leftUnit = FIELDS[left].unit;
  const rightPath = `${path}.when.right`;
  let right: Operand;
  if (when.right && typeof when.right === 'object' && Object.hasOwn(when.right, 'constant')) {
    const { constant } = record(when.right, rightPath, ['constant']);
    if (!validInteger(constant, FIELDS[left].min, FIELDS[left].max)) {
      return invalid(rightPath, `Use a bounded integer in ${leftUnit}.`);
    }
    right = Object.freeze({ constant });
  } else {
    const { slot, offset } = record(when.right, rightPath, ['slot'], ['offset']);
    const name = numericSlot(slot, `${rightPath}.slot`);
    if (name === left) return invalid(rightPath, 'A rule cannot compare a slot with itself.');
    if (FIELDS[name].unit !== leftUnit) return invalid(rightPath, 'Compare only equal units.');
    const max = maximumOffset[leftUnit];
    if (offset !== undefined && !validInteger(offset, -max, max)) {
      return invalid(rightPath, `Offsets must be bounded integers in ${leftUnit}.`);
    }
    right = Object.freeze(offset === undefined ? { slot: name } : { slot: name, offset });
  }
  return Object.freeze({ id, outcome, explanation: explanation.trim(), when: Object.freeze({ left: Object.freeze({ slot: left }), op, right }) });
}

function reverse(op: Operator): Operator {
  if (op === 'gt') return 'lt';
  if (op === 'gte') return 'lte';
  if (op === 'lt') return 'gt';
  if (op === 'lte') return 'gte';
  return op;
}

function conditionRanges(op: Operator, threshold: number, min: number, max: number): Interval[] {
  const below = { min, max: Math.min(max, threshold - 1) };
  const above = { min: Math.max(min, threshold + 1), max };
  const equal = { min: Math.max(min, threshold), max: Math.min(max, threshold) };
  const ranges = {
    lt: [below], lte: [{ min, max: Math.min(max, threshold) }],
    gt: [above], gte: [{ min: Math.max(min, threshold), max }],
    eq: [equal], ne: [below, above],
  };
  return ranges[op].filter((range) => range.min <= range.max);
}

function conditionDomain(rule: PolicyRule) {
  const { left: { slot }, right, op } = rule.when;
  if ('constant' in right) {
    const { min, max } = FIELDS[slot];
    return { key: slot, min, max, matches: conditionRanges(op, right.constant, min, max) };
  }
  const ordered = slot < right.slot;
  const [first, second] = ordered ? [slot, right.slot] : [right.slot, slot];
  const firstLimits = FIELDS[first];
  const secondLimits = FIELDS[second];
  const min = firstLimits.min - secondLimits.max;
  const max = firstLimits.max - secondLimits.min;
  const offset = right.offset ?? 0;
  return {
    key: `${first}-${second}`, min, max,
    matches: conditionRanges(ordered ? op : reverse(op), ordered ? offset : -offset, min, max),
  };
}

function mergeIntervals(ranges: readonly Interval[]): Interval[] {
  const sorted = [...ranges].sort((a, b) => a.min - b.min);
  const merged: Interval[] = [];
  for (const range of sorted) {
    const previous = merged.at(-1);
    if (previous && previous.max + 1 >= range.min) {
      merged[merged.length - 1] = { min: previous.min, max: Math.max(previous.max, range.max) };
    } else {
      merged.push(range);
    }
  }
  return merged;
}

function hasRequiredRail(rules: readonly PolicyRule[], field: NegotiableField, limit: 'budget' | 'riskCap') {
  return rules.some(({ when: { left, op, right } }) => {
    if (!('slot' in right)) return false;
    if (left.slot === field && right.slot === limit) {
      return (op === 'gt' || op === 'gte') && (right.offset ?? 0) <= 0;
    }
    return left.slot === limit && right.slot === field && (op === 'lt' || op === 'lte') && (right.offset ?? 0) >= 0;
  });
}

export function validatePolicy(value: unknown): Policy {
  if (value && typeof value === 'object' && verifiedPolicies.has(value as Policy)) return value as Policy;
  const program = record(value, 'root', ['version', 'rules', 'fallback']);
  if (program.version !== 1) return invalid('version', 'Only version 1 is supported.');
  const fallback = outcomes.find((candidate) => candidate === program.fallback);
  if (!fallback) return invalid('fallback', 'Provide an explicit approve, review, or reject outcome.');
  if (!Array.isArray(program.rules) || program.rules.length < 2 || program.rules.length > 12) {
    return invalid('rules', 'Provide between two and twelve conditions.');
  }
  const entries = program.rules;
  const rules = Array.from({ length: entries.length }, (_, index) => {
    const descriptor = Object.getOwnPropertyDescriptor(entries, index);
    if (!descriptor || !('value' in descriptor)) return invalid(`rules[${index}]`, 'Use a JSON array of rules.');
    return parseRule(descriptor.value, index);
  });
  if (new Set(rules.map((rule) => rule.id)).size !== rules.length) return invalid('rules', 'Rule identifiers must be unique.');
  const covered = new Map<string, Interval[]>();
  for (const rule of rules) {
    const { key, min, max, matches } = conditionDomain(rule);
    const prior = covered.get(key) ?? [];
    if (!matches.length) return invalid(rule.id, 'This comparison cannot match any allowed fact.');
    const merged = mergeIntervals(matches);
    if (merged.length === 1 && merged[0].min === min && merged[0].max === max) {
      return invalid(rule.id, 'This comparison matches every allowed fact. Use an explicit fallback.');
    }
    if (matches.every((range) => prior.some((previous) => previous.min <= range.min && previous.max >= range.max))) {
      return invalid(rule.id, 'An earlier condition already handles this entire range.');
    }
    covered.set(key, mergeIntervals([...prior, ...matches]));
  }
  if (!hasRequiredRail(rules, 'price', 'budget') || !hasRequiredRail(rules, 'risk', 'riskCap')) {
    return invalid('rules', 'Require review or rejection above both the budget and the risk ceiling.');
  }
  const policy = Object.freeze({ version: 1 as const, rules: Object.freeze(rules), fallback });
  verifiedPolicies.add(policy);
  return policy;
}

export const DEMO_POLICY = validatePolicy({
  version: 1,
  rules: [
    {
      id: 'budget-limit',
      when: { left: { slot: 'price' }, op: 'gt', right: { slot: 'budget' } },
      outcome: 'reject', explanation: 'The proposed price exceeds the internal budget.',
    },
    {
      id: 'risk-limit',
      when: { left: { slot: 'risk' }, op: 'gt', right: { slot: 'riskCap' } },
      outcome: 'review', explanation: 'The supplier risk exceeds the permitted score.',
    },
  ],
  fallback: 'approve',
});

function knownFacts(facts: Facts): { values: Facts; missing: ProcurementField[] } {
  const values: Facts = {};
  const missing: ProcurementField[] = [];
  for (const field of fields) {
    const descriptor = Object.getOwnPropertyDescriptor(facts, field);
    const value: unknown = descriptor && 'value' in descriptor ? descriptor.value : undefined;
    if (field === 'compliance') {
      if (typeof value === 'boolean') values.compliance = value;
      else missing.push(field);
    } else if (typeof value === 'number' && isFactValue(field, value)) {
      values[field] = value;
    } else {
      missing.push(field);
    }
  }
  return { values, missing };
}

function compare(left: number, op: Operator, right: number): boolean {
  switch (op) {
    case 'gt': return left > right;
    case 'gte': return left >= right;
    case 'lt': return left < right;
    case 'lte': return left <= right;
    case 'eq': return left === right;
    case 'ne': return left !== right;
  }
}

function rightValue(operand: Operand, facts: CompleteFacts): Trace['right'] {
  if ('constant' in operand) return { value: operand.constant };
  const offset = operand.offset ?? 0;
  return { slot: operand.slot, offset, value: facts[operand.slot] + offset };
}

function decide(policy: Policy, facts: CompleteFacts): Outcome {
  const rule = policy.rules.find(({ when }) => compare(facts[when.left.slot], when.op, rightValue(when.right, facts).value));
  return rule?.outcome ?? policy.fallback;
}

export function evaluatePolicy(input: Policy, facts: Facts): Evaluation {
  const policy = validatePolicy(input);
  const { values, missing } = knownFacts(facts);
  if (values.compliance === false) {
    return { outcome: 'reject', reason: 'Mandatory compliance failed. Resolve it through verified evidence before reconsidering.', missing, trace: [], appliedRule: 'mandatory-compliance' };
  }
  if (missing.length) {
    return { outcome: 'review', reason: 'Confirm the missing or invalid evidence before making a decision.', missing, trace: [], appliedRule: 'required-evidence' };
  }
  const known = values as CompleteFacts;
  const trace: Trace[] = [];
  let appliedRule: PolicyRule | undefined;
  for (const rule of policy.rules) {
    const left = { slot: rule.when.left.slot, value: known[rule.when.left.slot] };
    const right = rightValue(rule.when.right, known);
    const matched = compare(left.value, rule.when.op, right.value);
    const firstMatch = matched && !appliedRule;
    if (firstMatch) appliedRule = rule;
    trace.push({ id: rule.id, explanation: rule.explanation, outcome: rule.outcome, matched, applied: firstMatch, left, right, op: rule.when.op });
  }
  return {
    outcome: appliedRule?.outcome ?? policy.fallback,
    reason: appliedRule?.explanation ?? (policy.fallback === 'approve' ? 'All required checks cleared.' : 'The program sets this outcome when no condition matches.'),
    missing, trace, ...(appliedRule ? { appliedRule: appliedRule.id } : {}),
  };
}

function thresholds(policy: Policy, field: NegotiableField, facts: CompleteFacts): number[] {
  const cutPoints = new Set<number>();
  for (const { when } of policy.rules) {
    const { left, right } = when;
    if (left.slot === field) cutPoints.add(rightValue(right, facts).value);
    else if ('slot' in right && right.slot === field) cutPoints.add(facts[left.slot] - (right.offset ?? 0));
  }
  return [...cutPoints];
}

function partition(range: Interval, cutPoints: readonly number[]): Interval[] {
  // Every integer comparator is constant between adjacent thresholds, including equality at the cut.
  const split = [range.min, range.max + 1];
  for (const cut of cutPoints) {
    if (cut > range.min && cut <= range.max) split.push(cut);
    if (cut + 1 > range.min && cut + 1 <= range.max) split.push(cut + 1);
  }
  const ordered = [...new Set(split)].sort((a, b) => a - b);
  return ordered.slice(0, -1).map((min, index) => ({ min, max: ordered[index + 1] - 1 }));
}

function grid(policy: Policy, facts: CompleteFacts, priceRange: Interval, riskRange: Interval) {
  const prices = partition(priceRange, thresholds(policy, 'price', facts));
  const risks = partition(riskRange, thresholds(policy, 'risk', facts));
  const cells = prices.map((price) => risks.map((risk) => decide(policy, { ...facts, price: price.max, risk: risk.max })));
  return { prices, risks, cells, evaluatedRegions: prices.length * risks.length };
}

function changesFrom(facts: CompleteFacts, price: number, risk: number): Change[] {
  const changes: Change[] = [];
  if (facts.price !== price) changes.push({ field: 'price', from: facts.price, to: price, delta: price - facts.price });
  if (facts.risk !== risk) changes.push({ field: 'risk', from: facts.risk, to: risk, delta: risk - facts.risk });
  return changes;
}

type Candidate = { outcome: Outcome; price: number; risk: number; changeCount: number };
const objective = 'Fewest changed fields, then smallest price reduction, then smallest risk reduction.';

function closer(candidate: Candidate, previous: Candidate | undefined) {
  if (!previous || candidate.changeCount !== previous.changeCount) return !previous || candidate.changeCount < previous.changeCount;
  if (candidate.price !== previous.price) return candidate.price > previous.price;
  return candidate.risk > previous.risk;
}

export function analyzeCounterfactual(input: Policy, facts: Facts, target: Outcome = 'approve'): Counterfactual {
  const policy = validatePolicy(input);
  const current = evaluatePolicy(policy, facts);
  const empty = { target, changes: [], blockers: [], materialFields: [], evaluatedRegions: 0, objective };
  if (current.appliedRule === 'mandatory-compliance') {
    const status = target === current.outcome ? 'already' : 'impossible';
    return { ...empty, status, blockers: ['mandatory-compliance'], reason: 'Mandatory compliance is immutable in this simulation.' };
  }
  if (current.missing.length) {
    return { ...empty, status: 'unknown', blockers: ['required-evidence'], reason: 'Confirm missing evidence before calculating alternatives.' };
  }
  const known = knownFacts(facts).values as CompleteFacts;
  const { prices, risks, cells, evaluatedRegions } = grid(policy, known,
    { min: FIELDS.price.min, max: known.price }, { min: FIELDS.risk.min, max: known.risk });
  let bestTarget: Candidate | undefined;
  let bestAlternative: Candidate | undefined;
  for (const [priceIndex, price] of prices.entries()) {
    for (const [riskIndex, risk] of risks.entries()) {
      const outcome = cells[priceIndex][riskIndex];
      const candidate = { outcome, price: price.max, risk: risk.max,
        changeCount: Number(price.max !== known.price) + Number(risk.max !== known.risk) };
      if (outcome === target && closer(candidate, bestTarget)) bestTarget = candidate;
      if (outcome !== current.outcome && closer(candidate, bestAlternative)) bestAlternative = candidate;
    }
  }
  const materialFields = changingBoundaries(prices, risks, cells).drivers;
  const blockers = current.trace.filter((item) => item.matched).map((item) => item.id);
  const nearestChange = bestAlternative ? { outcome: bestAlternative.outcome, changes: changesFrom(known, bestAlternative.price, bestAlternative.risk) } : undefined;
  const base = { ...empty, materialFields, blockers, evaluatedRegions, ...(nearestChange ? { nearestChange } : {}) };
  if (current.outcome === target) return { ...base, status: 'already', reason: 'The current facts already produce this outcome.' };
  if (!bestTarget) return { ...base, status: 'impossible', reason: 'No allowed decrease in price or risk reaches this outcome while fixed constraints remain unchanged.' };
  return {
    ...base, status: 'exact', changes: changesFrom(known, bestTarget.price, bestTarget.risk),
    reason: 'The nearest feasible values were calculated across every decision region in the allowed integer domain.',
  };
}

function changingBoundaries(prices: readonly Interval[], risks: readonly Interval[], cells: readonly (readonly Outcome[])[]) {
  const drivers: NegotiableField[] = [];
  const boundaries: Array<{ field: NegotiableField; value: number }> = [];
  for (let p = 1; p < prices.length; p++) {
    if (cells[p].some((outcome, r) => outcome !== cells[p - 1][r])) boundaries.push({ field: 'price', value: prices[p].min });
  }
  if (boundaries.length) drivers.push('price');
  for (let r = 1; r < risks.length; r++) {
    if (cells.some((row) => row[r] !== row[r - 1])) boundaries.push({ field: 'risk', value: risks[r].min });
  }
  if (boundaries.some((entry) => entry.field === 'risk')) drivers.push('risk');
  return { drivers, boundaries };
}

function rangeFor(field: NegotiableField, range: Interval | undefined, center: number): Interval | undefined {
  if (!range) return { min: center, max: center };
  const limits = FIELDS[field];
  if (!validInteger(range.min, limits.min, center) || !validInteger(range.max, center, limits.max)) return undefined;
  return range;
}

export function analyzeAssurance(input: Policy, facts: Facts, ranges: Ranges = {}): Assurance {
  const policy = validatePolicy(input);
  const evaluation = evaluatePolicy(policy, facts);
  const empty = { current: evaluation.outcome, alternatives: [], drivers: [], boundaries: [], evaluatedRegions: 0 };
  if (evaluation.appliedRule === 'mandatory-compliance') {
    return { ...empty, status: 'stable', reason: 'Mandatory compliance blocks this case throughout every negotiable range.' };
  }
  if (evaluation.missing.length) {
    return { ...empty, status: 'unknown', reason: 'Supply verified evidence before assessing decision stability.' };
  }
  const known = knownFacts(facts).values as CompleteFacts;
  if (Reflect.ownKeys(ranges).some((key) => key !== 'price' && key !== 'risk')) {
    return { ...empty, status: 'unknown', reason: 'Only proposed price and supplier risk can vary in this analysis.' };
  }
  const price = rangeFor('price', ranges.price, known.price);
  const risk = rangeFor('risk', ranges.risk, known.risk);
  if (!price || !risk) {
    return { ...empty, status: 'unknown', reason: 'Use bounded integer uncertainty ranges that contain each current value.' };
  }
  const { prices, risks, cells, evaluatedRegions } = grid(policy, known, price, risk);
  const possible = new Set(cells.flat());
  const alternatives = outcomes.filter((outcome) => outcome !== evaluation.outcome && possible.has(outcome));
  const changes = changingBoundaries(prices, risks, cells);
  return {
    ...empty, ...changes, alternatives, evaluatedRegions, status: alternatives.length ? 'sensitive' : 'stable',
    reason: alternatives.length ? 'Verify the facts that can cross an outcome boundary and route this case for human review.'
      : 'The decision is the same in every integer region of the stated uncertainty ranges.',
  };
}

export function mapPolicyLandscape(input: Policy, facts: Facts, ranges: Required<Ranges>): PolicyLandscape {
  const policy = validatePolicy(input);
  const evaluation = evaluatePolicy(policy, facts);
  const empty = { current: evaluation.outcome, prices: [], risks: [], cells: [], boundaries: [], evaluatedRegions: 0 };
  const { price, risk } = ranges;
  const legal = (field: NegotiableField, interval: Interval) => {
    const domain = FIELDS[field];
    return validInteger(interval.min, domain.min, domain.max) && validInteger(interval.max, interval.min, domain.max);
  };
  if (!legal('price', price) || !legal('risk', risk)) {
    return { ...empty, status: 'unknown', reason: 'Choose valid integer ranges for the decision landscape.' };
  }
  if (evaluation.appliedRule === 'mandatory-compliance') {
    return { ...empty, status: 'exact', reason: 'The immutable compliance gate rejects this whole range.',
      prices: [price], risks: [risk], cells: [['reject']], evaluatedRegions: 1 };
  }
  // The axes supply price and risk. Only the private anchors are needed to draw the regions.
  const anchors = knownFacts(facts);
  if (anchors.missing.some((field) => field !== 'price' && field !== 'risk')) {
    return { ...empty, status: 'unknown', reason: 'Confirm the private budget, risk ceiling, and compliance before mapping policy outcomes.' };
  }
  const values = { ...anchors.values, price: price.min, risk: risk.min } as CompleteFacts;
  const regions = grid(policy, values, price, risk);
  const { boundaries } = changingBoundaries(regions.prices, regions.risks, regions.cells);
  return { ...regions, boundaries, status: 'exact', current: evaluation.outcome,
    reason: 'Every price and risk in the displayed integer ranges has the marked outcome.' };
}
